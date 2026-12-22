//! Knowledge grows, spreads between neighbors and can be lost. It decides each civ's age.

use crate::{
    contract::{age, biome, event, path, stage, status},
    economy::Good,
    effects::Effect,
    history::{History, trace},
};

/// Level at which each discovery is made, and how the log describes it.
pub const DISCOVERIES: [(f64, &str); 30] = [
    (0.45, "irrigate their fields"),
    (0.65, "weave cloth and fire pottery"),
    (0.85, "build carts with wheels"),
    (1.20, "keep written records"),
    (1.40, "smelt iron"),
    (1.60, "mint coins"),
    (1.80, "build paved roads"),
    (2.20, "grind grain with windmills"),
    (2.40, "turn soil with the heavy plough"),
    (2.60, "make paper"),
    (2.80, "steer by compass"),
    (3.00, "order the day by clocks"),
    (3.15, "print books with movable type"),
    (3.35, "fire cannon with gunpowder"),
    (3.55, "build ships for the open ocean"),
    (3.80, "grind lenses for telescopes"),
    (4.15, "drive engines with steam"),
    (4.40, "lay railways across the land"),
    (4.65, "send messages by telegraph"),
    (4.85, "protect children with vaccines"),
    (5.15, "light cities with electricity"),
    (5.40, "fly in powered aircraft"),
    (5.65, "broadcast by radio"),
    (5.85, "split the atom"),
    (6.20, "build electronic computers"),
    (6.45, "weave the world web"),
    (6.75, "edit the code of life"),
    (7.15, "put satellites in orbit"),
    (7.45, "harness fusion power"),
    (7.75, "live and work off Earth"),
];
const HIGHEST: f64 = 7.99;
const TRIBAL_LIMIT: f64 = 0.50;
/// A civ falls back an age only once it is this far below the line.
const SLACK: f64 = 0.12;
/// First discovery that can be kept as a state secret (paper, at 2.6).
const SECRET_FROM: usize = 9;
/// Years a secret is kept at most before it spreads on its own.
const SECRET_MAX: i32 = 70;
/// Yearly chance that a kept secret is stolen or spreads.
const SECRET_LEAK: f64 = 0.035;
/// High trace slot, well clear of the event-cause slots in `history::trace`.
/// Secrets live here so their state is hashed without adding fields elsewhere.
const SECRET_SLOT: u8 = 202;

/// Short names of the discoveries that can become tech secrets, from `SECRET_FROM` on.
const SECRET_TECH: [&str; 21] = [
    "paper",
    "the compass",
    "clocks",
    "movable type",
    "gunpowder",
    "ocean ships",
    "the telescope",
    "the steam engine",
    "the railway",
    "the telegraph",
    "vaccines",
    "electric light",
    "powered flight",
    "radio",
    "the atom",
    "the computer",
    "the world wide web",
    "gene editing",
    "the satellite",
    "fusion power",
    "life off Earth",
];

const KEPT_WHY: &str = "its scholars kept the new craft close";
const STOLEN_WHY: &str = "a rival learned the secret by stealth";
const SPREAD_WHY: &str = "the secret spread through trade and travel";

fn secret_key(civ: u16, discovery: usize) -> u32 {
    u32::from(civ) << 8 | discovery as u32
}

/// 0409: the discoveries as a Markdown page for the docs: each age with what is learned in it,
/// in order, and a Mermaid chain showing that each one needs the one before.
pub fn tech_tree_markdown() -> String {
    const AGES: [&str; 8] = [
        "Tribal Age",
        "Ancient Age",
        "Medieval Age",
        "Age of Sail",
        "Industrial Age",
        "Modern Age",
        "Information Age",
        "Space Age",
    ];
    let mut out = String::from(
        "# Discoveries\n\nWritten by `cargo run --example techgraph`; do not edit by hand.\n\n\
         Knowledge grows as one number per realm. Each discovery is made when it passes the \
         level shown, so each needs every one above it. The whole number of knowledge is the age.\n",
    );
    for (index, name) in AGES.iter().enumerate() {
        let list: Vec<&(f64, &str)> = DISCOVERIES
            .iter()
            .filter(|(level, _)| age_for(*level) as usize == index)
            .collect();
        out.push_str(&format!("\n## {name}\n\n"));
        if list.is_empty() {
            out.push_str("Nothing is discovered in this age; it is the start.\n");
        }
        for (level, skill) in list {
            out.push_str(&format!("- {level:.2}: {skill}\n"));
        }
    }
    out.push_str("\n## Chain\n\n```mermaid\nflowchart TD\n");
    for (i, (_, skill)) in DISCOVERIES.iter().enumerate() {
        out.push_str(&format!("  d{i}[\"{skill}\"]\n"));
        if i > 0 {
            out.push_str(&format!("  d{} --> d{i}\n", i - 1));
        }
    }
    out.push_str("```\n");
    out
}

fn age_for(knowledge: f64) -> u8 {
    (knowledge.max(0.0) as u8).min(age::SPACE)
}

/// The known goods of the world for one year, gathered once so a realm can ask
/// what it lacks without walking every region for every good.
struct KnownGoods {
    /// One bit per good, for the regions each civ owns.
    by_civ: Vec<u32>,
    /// Whether any region anywhere holds a good that is known.
    anywhere: bool,
}

impl KnownGoods {
    fn gather(history: &History) -> Self {
        let mut by_civ = vec![0; history.civs.len()];
        let mut anywhere = false;
        for region in 1..history.owner.len() as u16 {
            let held = history.known_goods(region);
            if held == 0 {
                continue;
            }
            anywhere = true;
            let owner = history.owner[region as usize] as usize;
            if owner != 0 {
                by_civ[owner] |= held;
            }
        }
        Self { by_civ, anywhere }
    }

    fn has(&self, civ: u16, good: Good) -> bool {
        self.by_civ
            .get(civ as usize)
            .is_some_and(|bits| bits & (1 << good as u8) != 0)
    }
}

impl History {
    /// Each tech path gives its civ a modest edge, 5 to 25 percent once it matures.
    pub fn ages_effect(&self, civ: u16) -> Effect {
        let c = self.civ(civ);
        // Gunpowder only starts to matter at 2.6, the others at 1.6.
        let (start, span) = if c.path == path::GUNPOWDER {
            (2.6, 1.5)
        } else {
            (1.6, 2.0)
        };
        let bonus = 1.05 + 0.20 * ((c.knowledge - start) / span).clamp(0.0, 1.0);
        let mut effect = Effect::NONE;
        match c.path {
            path::SHIPS | path::CRAFTS => effect.wealth = bonus,
            path::GUNPOWDER => effect.arms = bonus,
            path::LEARNING => effect.learning = bonus,
            path::HORSES => {
                effect.arms = bonus;
                effect.governs = bonus;
                if c.age >= age::INDUSTRIAL {
                    effect.learning = 0.95;
                }
            }
            _ => {}
        }
        effect
    }

    pub fn spread_knowledge(&mut self) {
        let realms = self.realms();
        let total: f64 = realms.iter().map(|&id| self.civ(id).knowledge).sum();
        let usual = total / (realms.len().max(1) as f64);
        let best = realms
            .iter()
            .map(|&id| self.civ(id).knowledge)
            .fold(0.0, f64::max);
        let pace = self.world_pace(best);
        let hidden = self.secret_holders();
        // Goods do not change while knowledge spreads, so gather them once.
        let held = KnownGoods::gather(self);
        for id in self.alive.clone() {
            self.learn(id, usual, best, pace, &hidden, &held);
        }
        for &id in &realms {
            self.pick_path(id, usual);
            self.change_age(id);
            self.name_discoveries(id);
        }
        self.keep_secrets();
        self.teach_regions();
    }

    /// Living realms that currently keep at least one tech secret, in id order.
    fn secret_holders(&self) -> Vec<u16> {
        let mut holders = Vec::new();
        for (&(_, key), &(value, _)) in self
            .traces
            .range((SECRET_SLOT, 0)..=(SECRET_SLOT, u32::MAX))
        {
            if value == 0 {
                continue;
            }
            let civ = (key >> 8) as u16;
            if holders.last() != Some(&civ) && self.is_alive(civ) {
                holders.push(civ);
            }
        }
        holders
    }

    /// Where the leading realm is expected to stand. A world that lags the schedule
    /// quickens a little (trade, schools and copying find a way), one ahead of it eases.
    fn world_pace(&self, best: f64) -> f64 {
        const SCHEDULE: [(f64, f64); 8] = [
            (-2300.0, 0.5),
            (-1650.0, 1.0),
            (540.0, 2.0),
            (1480.0, 3.0),
            (1800.0, 4.0),
            (1940.0, 5.0),
            (2030.0, 6.0),
            (2100.0, 7.0),
        ];
        let year = f64::from(self.year);
        if year < SCHEDULE[0].0 {
            return 1.0;
        }
        let expected = SCHEDULE
            .windows(2)
            .find(|w| year <= w[1].0)
            .map_or(7.0, |w| {
                w[0].1 + (w[1].1 - w[0].1) * (year - w[0].0) / (w[1].0 - w[0].0)
            });
        let gap = expected - best;
        if gap > 0.0 {
            // The first farms and towns are the hardest step, so help is stronger there.
            let help = if best < 1.0 { 3.0 } else { 2.2 };
            1.0 + help * gap.min(1.3)
        } else {
            1.0 / (1.0 + 6.0 * (-gap - 0.04).max(0.0))
        }
    }

    /// Whether a civ has no region with this good and no trading partner that does.
    /// Nothing is lacking while the whole world has no goods at all.
    fn lacks_good(&self, id: u16, good: Good, held: &KnownGoods) -> bool {
        let has = |civ: u16| held.has(civ, good);
        if has(id) {
            return false;
        }
        let partners = self
            .contacts_of(id)
            .into_iter()
            .filter(|&o| matches!(self.status_between(id, o), status::TRADE | status::ALLIED));
        if partners.into_iter().any(has) {
            return false;
        }
        held.anywhere
    }

    /// `usual` is the average knowledge of all realms, `best` the highest.
    /// `hidden` lists the living realms keeping a tech secret.
    fn learn(
        &mut self,
        id: u16,
        usual: f64,
        best: f64,
        world: f64,
        hidden: &[u16],
        held: &KnownGoods,
    ) {
        let civ = self.civ(id);
        let mut gain = 0.0;
        if civ.stage == stage::TRIBE {
            let settled = self.settlements[civ.capital as usize].size > 0;
            let fertile = (self.world.regions[civ.home as usize].fertility / 14.0).min(1.3);
            gain += if settled {
                0.00075 * fertile * civ.vigor * world.max(1.0)
            } else {
                0.0001
            };
        } else {
            let crowd = civ.population / (civ.population + 60_000.0);
            let calm = 0.35 + 0.9 * civ.stability;
            // Roads, writing and trade slowly quicken the whole world.
            let quicker = (f64::from(self.year + 1_500) / 2_200.0).clamp(0.0, 1.4);
            let pace = if civ.knowledge < 1.0 {
                0.00080
            } else if civ.knowledge < 3.0 {
                0.00016 + 0.00100 * quicker
            } else {
                // Each later age comes sooner than the one before.
                [0.0030, 0.0085, 0.0150, 0.0200, 0.0060][(civ.knowledge as usize - 3).min(4)]
            };
            // Being far ahead of everyone means finding everything out alone.
            let alone = 1.0 + 1.5 * (civ.knowledge - usual - 0.15).max(0.0);
            gain +=
                pace * if civ.knowledge >= 1.0 {
                    world
                } else {
                    world.max(1.0)
                } / alone
                    * (0.55 + 0.75 * crowd)
                    * calm
                    * civ.vigor;
            // 0385: a schooled people reads, writes and finds things out faster.
            gain *= 1.0 + 0.25 * self.schooling_of(id);
            // 0386: where the priests rule, new ideas that question the old order come slower,
            // until the industrial age makes them too useful to forbid.
            gain *= faith_brake(civ.government, civ.knowledge);
            // 1093: the discovery slider.
            gain *= self.tuning.discovery;
            // Alone, without a single neighbor to learn from, ideas come slowly.
            if civ.knowledge >= 1.0 && self.contacts_of(id).is_empty() {
                gain *= 0.8;
            }
            // Industry needs coal, and later oil.
            let k = civ.knowledge;
            if (3.9..4.9).contains(&k) && self.lacks_good(id, Good::Coal, held) {
                gain *= 0.35;
            } else if k >= 4.9 && self.lacks_good(id, Good::Oil, held) {
                gain *= 0.5;
            }
        }
        // Contact with someone who knows more is worth a lot. Trade doubles it.
        let mut traders = 0;
        for other in self.contacts_of(id) {
            let ahead = self.civ(other).knowledge - civ.knowledge;
            let bond = self.status_between(id, other);
            if bond == status::TRADE || bond == status::ALLIED {
                traders += 1;
            }
            if ahead > 0.0 && bond != status::WAR {
                let rate = if matches!(bond, status::TRADE | status::ALLIED) {
                    0.0005
                } else {
                    0.00015
                };
                // Printing, steam and wires carry ideas faster.
                // Partners of the world leader copy it faster still.
                let leader = if (best - self.civ(other).knowledge).abs() < 0.05
                    && matches!(bond, status::TRADE | status::ALLIED)
                {
                    1.6
                } else {
                    1.0
                };
                // A realm guarding a secret gives away much less of what it knows.
                let secrecy = if hidden.binary_search(&other).is_ok() {
                    0.5
                } else {
                    1.0
                };
                gain +=
                    rate * leader * secrecy * ahead * (1.0 + 4.0 * (civ.knowledge - 2.0).max(0.0));
            }
        }
        gain *= 1.0 + 0.06 * f64::from(traders.min(4));
        gain *= self.effect(id).learning;
        let luck = self.dice.learning.range(0.5, 1.5);
        let civ = self.civ_mut(id);
        civ.knowledge += gain * luck;
        if civ.stage > stage::TRIBE && civ.stability < 0.3 {
            civ.knowledge -= 0.0022;
        }
        // Rarely, a shattered modern state loses factories, grids and know-how at once.
        let shaky = civ.stage > stage::TRIBE && civ.knowledge >= 4.2 && civ.stability < 0.15;
        let known = civ.knowledge;
        if shaky && self.dice.learning.chance(1.0 / 250.0) {
            self.civ_mut(id).knowledge = known - 0.4;
        }
        let civ = self.civ_mut(id);
        // Without towns and rulers, a people can only keep so much alive.
        let most = if civ.stage == stage::TRIBE {
            TRIBAL_LIMIT
        } else {
            HIGHEST
        };
        civ.knowledge = civ.knowledge.clamp(0.0, most);
        // Once the world has printing, nobody who had it falls back past it.
        if civ.age >= age::SAIL && self.furthest >= age::SAIL {
            let civ = self.civ_mut(id);
            civ.knowledge = civ.knowledge.max(f64::from(age::SAIL));
        }
    }

    /// Chooses a tech path the first time a realm passes 1.6, from its land and character.
    /// Rarely, a realm that lags behind the rest switches to another one.
    fn pick_path(&mut self, id: u16, usual: f64) {
        let civ = self.civ(id);
        if civ.knowledge < 1.6 {
            return;
        }
        let (old, name, home) = (civ.path, civ.name.clone(), civ.home);
        let switching = old != path::NONE
            && civ.knowledge < usual - 0.25
            && self.dice.paths.chance(1.0 / 400.0);
        if old != path::NONE && !switching {
            return;
        }
        let new = self.best_path(id, old);
        self.civ_mut(id).path = new;
        // Most choices pass unrecorded.
        if self.dice.paths.chance(0.4) {
            let text = path_text(new, &name, self.dice.paths.below(3));
            self.log(event::CULTURE, &[id], home, false, text);
            self.set_last_why(0, "what its lands and neighbors favored");
        }
    }

    fn best_path(&mut self, id: u16, old: u8) -> u8 {
        let (mut total, mut coast, mut steppe, mut hard) = (0.0, 0.0, 0.0, 0.0);
        for r in 1..self.owner.len() {
            if self.owner[r] != id {
                continue;
            }
            let region = &self.world.regions[r];
            total += 1.0;
            coast += f64::from(u8::from(region.coast));
            steppe += f64::from(u8::from(region.biome == biome::STEPPE));
            hard += f64::from(u8::from(matches!(
                region.biome,
                biome::MOUNTAIN | biome::FOREST
            )));
        }
        let total = f64::max(total, 1.0);
        let civ = self.civ(id);
        let scores = [
            (path::SHIPS, 2.2 * coast / total),
            (path::HORSES, 2.4 * steppe / total),
            (path::CRAFTS, 1.8 * hard / total),
            (path::GUNPOWDER, 3.0 * (civ.temper - 0.5).max(0.0)),
            (path::LEARNING, 0.2 + 2.0 * (civ.stability - 0.45).max(0.0)),
        ];
        let mut best = (path::LEARNING, -1.0);
        for (kind, score) in scores {
            let noisy = score + self.dice.paths.range(0.0, 0.3);
            if kind != old && noisy > best.1 {
                best = (kind, noisy);
            }
        }
        best.0
    }

    fn change_age(&mut self, id: u16) {
        let civ = self.civ(id);
        let (now, fitting) = (civ.age, age_for(civ.knowledge));
        let (name, home) = (civ.name.clone(), civ.home);
        if fitting > now {
            let fitting = now + 1;
            self.civ_mut(id).age = fitting;
            let first = !self
                .alive
                .iter()
                .any(|&other| other != id && self.civ(other).age >= fitting);
            let text = if fitting > age::MEDIEVAL {
                age_text(
                    fitting,
                    &name,
                    self.dice.learning.below(2),
                    first && self.furthest < fitting,
                )
            } else if fitting == age::ANCIENT {
                match self.dice.learning.below(2) {
                    0 => format!("*{name}* entered the Ancient Age with bronze working."),
                    _ => format!(
                        "Smiths in *{name}* cast the first bronze. The Ancient Age began there."
                    ),
                }
            } else {
                match self.dice.learning.below(2) {
                    0 => format!("*{name}* entered the Medieval Age under its first knights."),
                    _ => {
                        format!("Lords and castles now rule *{name}*. Its Medieval Age has begun.")
                    }
                }
            };
            let teacher = self
                .contacts_of(id)
                .into_iter()
                .filter(|&other| self.is_alive(other) && self.civ(other).age >= fitting)
                .map(|other| {
                    (
                        self.trace_of(trace::AGE, age_key(other, fitting), 3_000),
                        other,
                    )
                })
                .find(|&(event, _)| event != 0);
            let (cause, why) = match teacher {
                Some((event, other)) => (
                    event,
                    crate::war::fit("its neighbour had shown the way: ", &self.civ(other).name),
                ),
                None if first => (0, "its people found the way before anyone else".to_owned()),
                None => (0, "years of learning and steady harvests".to_owned()),
            };
            let event = self.log_why(event::DISCOVERY, &[id], home, true, text, cause, &why);
            self.trace_set(trace::AGE, age_key(id, fitting), event);
            self.mark_key(id, event);
            if first && self.furthest < fitting {
                self.mark_epoch(event);
            }
        } else if age_for(civ.knowledge + SLACK) < now
            && (now > age::SAIL || self.furthest < age::SAIL)
        {
            self.civ_mut(id).age = now - 1;
            let text = if now > age::SAIL {
                fall_text(now, &name, self.dice.learning.below(2))
            } else {
                match self.dice.learning.below(2) {
                    0 => format!("Old crafts were forgotten as *{name}* sank into a dark age."),
                    _ => format!("The archives of *{name}* burned, and a dark age followed."),
                }
            };
            let key = u32::from(id);
            let trouble = [
                trace::FALL,
                trace::UPHEAVAL,
                trace::HUNGER,
                trace::LOST_CAPITAL,
            ]
            .into_iter()
            .map(|slot| self.trace_of(slot, key, 25))
            .max()
            .unwrap_or(0);
            let why = "trouble at home scattered its scholars";
            let event = self.log_why(event::COLLAPSE, &[id], home, true, text, trouble, why);
            self.mark_key(id, event);
        }
    }

    /// Logs a discovery for the first three civs that make it. After that it is old news.
    fn name_discoveries(&mut self, id: u16) {
        let next = self.civ(id).learned as usize;
        let Some(&(level, skill)) = DISCOVERIES.get(next) else {
            return;
        };
        if self.civ(id).knowledge < level {
            return;
        }
        self.civ_mut(id).learned += 1;
        self.discoveries[next] = self.discoveries[next].saturating_add(1);
        let (name, home) = (self.civ(id).name.clone(), self.civ(id).home);
        let first = self.discoveries[next] == 1;
        match self.discoveries[next] {
            1 => {
                let text = format!("*{name}* was the first to {skill}.");
                let why = "its people tried what no one had tried";
                let event = self.log_why(event::DISCOVERY, &[id], home, true, text, 0, why);
                self.trace_set(trace::DISCOVERY, next as u32, event);
            }
            2 | 3 => {
                let text = format!("*{name}* learned to {skill}.");
                let first = self.trace_of(trace::DISCOVERY, next as u32, 3_000);
                let why = "the idea spread from those who knew it";
                self.log_why(event::DISCOVERY, &[id], home, false, text, first, why);
            }
            _ => {}
        }
        if first {
            self.maybe_keep_secret(id, next, &name, home);
        }
    }

    /// A first discoverer may keep a later craft to itself for a while.
    fn maybe_keep_secret(&mut self, id: u16, discovery: usize, name: &str, home: u16) {
        if discovery < SECRET_FROM {
            return;
        }
        let keep = match self.civ(id).path {
            path::GUNPOWDER => 0.78,
            path::LEARNING => 0.68,
            _ => 0.60,
        };
        if !self.dice.learning.chance(keep) {
            return;
        }
        self.trace_set(SECRET_SLOT, secret_key(id, discovery), 1);
        let Some(&tech) = SECRET_TECH.get(discovery - SECRET_FROM) else {
            return;
        };
        let texts = vec![
            format!("*{name}* kept the secret of {tech} to itself."),
            format!("*{name}* guarded {tech} as a state secret."),
            format!("Scholars in *{name}* held the secret of {tech} close."),
        ];
        self.say_secret(&[id], home, KEPT_WHY, &texts);
    }

    /// Resolves kept secrets that were stolen, spread, or whose holder is gone.
    fn keep_secrets(&mut self) {
        let active: Vec<(u32, i32)> = self
            .traces
            .range((SECRET_SLOT, 0)..=(SECRET_SLOT, u32::MAX))
            .filter_map(|(&(_, key), &(value, year))| (value != 0).then_some((key, year)))
            .collect();
        if active.is_empty() {
            return;
        }
        let realms = self.realms();
        for (key, since) in active {
            let holder = (key >> 8) as u16;
            let discovery = (key & 0xff) as usize;
            if !self.is_alive(holder) || discovery < SECRET_FROM || discovery >= DISCOVERIES.len() {
                self.traces.remove(&(SECRET_SLOT, key));
                continue;
            }
            if self.year <= since {
                continue;
            }
            // Another realm reaching the same discovery ends the secret.
            let knower = realms
                .iter()
                .copied()
                .find(|&other| other != holder && self.civ(other).learned as usize > discovery);
            if let Some(other) = knower {
                self.finish_secret(holder, discovery, other, false, key);
                continue;
            }
            let age = self.year - since;
            let due = age >= SECRET_MAX || self.dice.learning.chance(SECRET_LEAK);
            if !due {
                continue;
            }
            let contacts: Vec<u16> = self
                .contacts_of(holder)
                .into_iter()
                .filter(|&other| {
                    other != holder && self.is_alive(other) && self.civ(other).stage > stage::TRIBE
                })
                .collect();
            if contacts.is_empty() {
                let other = realms.iter().copied().find(|&other| other != holder);
                if let Some(other) = other {
                    self.finish_secret(holder, discovery, other, false, key);
                } else {
                    self.traces.remove(&(SECRET_SLOT, key));
                }
                continue;
            }
            let hostile: Vec<u16> = contacts
                .iter()
                .copied()
                .filter(|&other| {
                    matches!(
                        self.status_between(holder, other),
                        status::WAR | status::RIVAL
                    )
                })
                .collect();
            let friendly: Vec<u16> = contacts
                .iter()
                .copied()
                .filter(|&other| {
                    matches!(
                        self.status_between(holder, other),
                        status::TRADE | status::ALLIED
                    )
                })
                .collect();
            let stolen = !hostile.is_empty() && self.dice.learning.chance(0.6);
            let pool = if stolen {
                hostile
            } else if !friendly.is_empty() {
                friendly
            } else {
                contacts
            };
            let pick = self.dice.learning.below(pool.len() as u32) as usize;
            let other = pool[pick];
            self.finish_secret(holder, discovery, other, stolen, key);
        }
    }

    /// Ends one kept secret with a stolen or spread event and gives the receiver a lift.
    fn finish_secret(&mut self, holder: u16, discovery: usize, other: u16, stolen: bool, key: u32) {
        if discovery < SECRET_FROM {
            return;
        }
        let Some(&tech) = SECRET_TECH.get(discovery - SECRET_FROM) else {
            return;
        };
        self.traces.remove(&(SECRET_SLOT, key));
        let holder_name = self.civ(holder).name.clone();
        let other_name = self.civ(other).name.clone();
        let home = self.civ(holder).home;
        let gain = if stolen { 0.05 } else { 0.03 };
        let civ = self.civ_mut(other);
        civ.knowledge = (civ.knowledge + gain).clamp(0.0, HIGHEST);
        let (texts, why) = if stolen {
            (
                vec![
                    format!("*{other_name}* stole the secret of {tech} from *{holder_name}*."),
                    format!(
                        "A spy of *{other_name}* carried the secret of {tech} out of *{holder_name}*."
                    ),
                    format!(
                        "*{holder_name}* lost the secret of {tech} to agents of *{other_name}*."
                    ),
                ],
                STOLEN_WHY,
            )
        } else {
            (
                vec![
                    format!("The secret of {tech} spread from *{holder_name}* to *{other_name}*."),
                    format!(
                        "*{other_name}* learned the secret of {tech} from *{holder_name}*, and the secret was out."
                    ),
                    format!(
                        "Traders carried the secret of {tech} from *{holder_name}* to *{other_name}*."
                    ),
                ],
                SPREAD_WHY,
            )
        };
        self.say_secret(&[holder, other], home, why, &texts);
    }

    /// Logs one secret story, choosing a wording that fits and reads cleanly.
    fn say_secret(&mut self, civs: &[u16], home: u16, why: &str, texts: &[String]) {
        let start = self.dice.learning.below(texts.len() as u32) as usize;
        let text = (0..texts.len())
            .map(|i| &texts[(start + i) % texts.len()])
            .find(|text| {
                text.chars().count() <= 120
                    && !text.contains("**")
                    && !text.contains("  ")
                    && !text.contains('\u{2014}')
            })
            .cloned();
        if let Some(text) = text {
            self.log_why(event::DISCOVERY, civs, home, false, text, 0, why);
        }
    }

    /// Skills a new civ starts with do not count as discoveries.
    pub fn skip_known_discoveries(&mut self, id: u16) {
        let knowledge = self.civ(id).knowledge;
        let known = DISCOVERIES.iter().filter(|d| d.0 <= knowledge).count();
        self.civ_mut(id).learned = known as u8;
        self.civ_mut(id).age = age_for(knowledge);
    }

    /// Land catches up with whoever lives there. Free land learns slowly from its neighbors.
    fn teach_regions(&mut self) {
        for region in 1..self.owner.len() {
            let here = self.knowledge[region];
            let ruler = match (self.owner[region], self.settled[region]) {
                (0, 0) => 0,
                (0, settlement) => self.settlements[settlement as usize].civ,
                (owner, _) => owner,
            };
            self.knowledge[region] = if ruler != 0 {
                here + 0.03 * (self.civ(ruler).knowledge - here)
            } else {
                let neighbors = &self.world.regions[region].neighbors;
                let best = neighbors
                    .iter()
                    .map(|&n| self.knowledge[n as usize])
                    .fold(0.0, f64::max);
                // Without a realm to keep it alive, most advanced knowledge fades.
                let ceiling = (best * 0.7).min(0.48);
                here + if ceiling > here {
                    0.0025 * (ceiling - here)
                } else {
                    0.004 * (ceiling - here)
                }
            };
        }
    }
}

/// The log line for a civ entering `age` 3 to 7. The world's first gets its own wording.
fn age_text(age: u8, name: &str, variant: u32, first: bool) -> String {
    let i = usize::from(age) - 3;
    if first {
        return [
            "The world's first Age of Sail began in *NAME*, whose ships crossed the open ocean.",
            "*NAME* lit the world's first factory fires. The Industrial Age began there.",
            "The world's first Modern Age dawned in *NAME*, with wires, engines and wings.",
            "In *NAME* the world's first great web of knowledge was woven. The Information Age began.",
            "*NAME* was first in the world to leave the sky behind. The Space Age began.",
        ][i]
            .replace("NAME", name);
    }
    [
        [
            "*NAME* entered the Age of Sail. Its ships now cross the open ocean.",
            "Printing presses and deep-sea ships opened the Age of Sail in *NAME*.",
        ],
        [
            "Steam and coal drive the mills of *NAME*. Its Industrial Age has begun.",
            "*NAME* raised its first factories and railways. The Industrial Age began.",
        ],
        [
            "Electric light and engines fill the cities of *NAME*. Its Modern Age began.",
            "*NAME* took to the air and the wire. Its Modern Age has begun.",
        ],
        [
            "*NAME* joined its people into one web of knowledge. The Information Age began.",
            "Computers now run the offices and banks of *NAME*. Its Information Age began.",
        ],
        [
            "Rockets of *NAME* leave the sky behind. Its Space Age has begun.",
            "*NAME* put its first crew in orbit. The Space Age began there.",
        ],
    ][i][variant as usize % 2]
        .replace("NAME", name)
}

/// The log line for a civ falling out of `age` 4 to 7.
fn fall_text(age: u8, name: &str, variant: u32) -> String {
    [
        [
            "Coal ran short and the mills of *NAME* stood idle. Its Industrial Age faded.",
            "The railways of *NAME* rusted as its factories closed one by one.",
        ],
        [
            "Blackouts darkened the cities of *NAME*, and its lost factories were not rebuilt.",
            "The power grids of *NAME* failed. Its Modern Age slipped away.",
        ],
        [
            "The great web of *NAME* went dark, and its data and know-how were lost.",
            "Servers fell silent across *NAME*. The Information Age ended there.",
        ],
        [
            "*NAME* lost its launch sites and fell out of the Space Age.",
            "The orbital works of *NAME* were abandoned, and its rockets never flew again.",
        ],
    ][usize::from(age) - 4][variant as usize % 2]
        .replace("NAME", name)
}

/// A quiet line for a realm that has settled on a tech path.
fn path_text(kind: u8, name: &str, variant: u32) -> String {
    let lines: [&str; 3] = match kind {
        path::SHIPS => [
            "*NAME* turned to the sea, and its shipwrights grew famous.",
            "Harbors and shipyards came to matter most in *NAME*.",
            "The people of *NAME* looked to the sea for their future.",
        ],
        path::GUNPOWDER => [
            "Armorers in *NAME* made war their craft and chased new weapons.",
            "The smiths of *NAME* began to ask what burning powder could do.",
            "*NAME* put its trust in fire and iron.",
        ],
        path::CRAFTS => [
            "The guilds of *NAME* grew strong, and its workshops multiplied.",
            "Masons and smiths gave *NAME* a name for fine work.",
            "*NAME* became a land of makers and tools.",
        ],
        path::HORSES => [
            "Riders came to rule the plains of *NAME*, and its herds grew large.",
            "*NAME* trusted the horse above all, for war and for travel.",
            "The roads of *NAME* belonged to its horsemen.",
        ],
        _ => [
            "Scholars in *NAME* gathered in schools and kept great libraries.",
            "*NAME* honored learning, and its teachers grew in number.",
            "The rulers of *NAME* paid for books and for those who read them.",
        ],
    };
    lines[variant as usize % 3].replace("NAME", name)
}

/// The key of a civ reaching an age, for `History::traces`.
fn age_key(civ: u16, age: u8) -> u32 {
    u32::from(civ) << 8 | u32::from(age)
}

/// 0386: how much a priestly government slows discovery: by 15% until the industrial age.
pub(crate) fn faith_brake(government: u8, knowledge: f64) -> f64 {
    if government == crate::contract::government::THEOCRACY && knowledge < 4.0 {
        0.85
    } else {
        1.0
    }
}

#[cfg(test)]
mod faith_brake_tests {
    use super::faith_brake;
    use crate::contract::government;

    #[test]
    fn priests_slow_discovery_until_industry() {
        assert_eq!(faith_brake(government::THEOCRACY, 2.0), 0.85);
        assert_eq!(faith_brake(government::THEOCRACY, 4.2), 1.0);
        assert_eq!(faith_brake(government::MONARCHY, 2.0), 1.0);
    }
}
