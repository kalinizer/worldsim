//! Military eras, from spears to drones.
//!
//! Every realm has an arms level of its own, separate from what it knows. New
//! kinds of war appear first where the knowledge and the means are, mostly at
//! the edges of the steppe, and spread through contact and war.

use std::collections::BTreeMap;

use crate::{
    contract::{biome, event, path, status},
    economy::Good,
    effects::Effect,
    hash::StateHasher,
    history::History,
};

/// Marks a realm whose level has not been set yet.
const UNSET: u8 = 255;

struct Kind {
    name: &'static str,
    /// Knowledge a realm needs before it can field this.
    knowledge: f64,
    /// Whether the realm must keep horses to invent it.
    horses: bool,
}

const fn kind(name: &'static str, knowledge: f64, horses: bool) -> Kind {
    Kind {
        name,
        knowledge,
        horses,
    }
}

/// Level 1 is the first entry, and so on up to level 13.
const KINDS: [Kind; 13] = [
    kind("bronze spears", 0.9, false),
    kind("chariots", 1.15, true),
    kind("iron weapons", 1.5, false),
    kind("horse archers", 1.75, true),
    kind("heavy knights", 2.2, true),
    kind("pikes and crossbows", 2.45, false),
    kind("cannon", 2.9, false),
    kind("muskets", 3.3, false),
    kind("rifles and railways", 4.1, false),
    kind("machine guns and trenches", 4.6, false),
    kind("tanks and planes", 5.2, false),
    kind("missiles", 6.0, false),
    kind("drones", 6.6, false),
];
/// Index of the kinds the whole world remembers the first use of.
const CANNON: usize = 6;
const TANKS: usize = 10;
/// How many realms get an event for taking up a kind.
const LOGGED: u8 = 3;

#[derive(Default)]
pub struct WarfareState {
    /// By civ id. `UNSET` until the realm is first seen.
    arms: Vec<u8>,
    /// How many realms have taken up each kind.
    adopters: [u8; 13],
    /// Per civ: who took its capital, when, and the town's name.
    grudges: BTreeMap<u16, (u16, i32, String)>,
}

impl WarfareState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.bytes(&self.arms);
        hasher.bytes(&self.adopters);
        for (civ, (enemy, year, place)) in &self.grudges {
            hasher.u16(*civ);
            hasher.u16(*enemy);
            hasher.i32(*year);
            hasher.str(place);
        }
    }
}

/// Which line of a war a text is for.
#[derive(Clone, Copy)]
pub enum Line {
    Declare,
    Capture,
    Siege,
    Capital,
    Conquest,
    Win,
    Draw,
}

/// The names a war text may use.
pub struct Fields<'a> {
    pub a: &'a str,
    pub d: &'a str,
    pub place: &'a str,
    pub war: &'a str,
    pub years: i32,
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_warfare(&mut self) {}

    /// Runs every year.
    pub fn arm_realms(&mut self) {
        let wanted = self.civs.len();
        if self.warfare.arms.len() < wanted {
            self.warfare.arms.resize(wanted, UNSET);
        }
        self.warfare
            .grudges
            .retain(|&civ, _| self.alive.contains(&civ));
        for id in self.realms() {
            if self.warfare.arms[id as usize] == UNSET {
                self.inherit_arms(id);
            }
            self.advance_arms(id);
        }
    }

    /// The arms level of a realm, 0 to 13.
    pub fn arms_level(&self, id: u16) -> u8 {
        match self.warfare.arms.get(id as usize) {
            Some(&level) if level != UNSET => level,
            _ => 0,
        }
    }

    /// The age of war a realm fights in, 0 (hillforts and raids) to 5 (drones).
    pub fn war_era(&self, id: u16) -> u8 {
        match self.arms_level(id) {
            0..=3 => 0,
            4..=6 => 1,
            7..=8 => 2,
            9..=10 => 3,
            11..=12 => 4,
            _ => 5,
        }
    }

    /// Modern wars are quick: 1 up to the sail age, 1.6 from the information age.
    pub fn war_pace(&self, key: (u16, u16)) -> f64 {
        let age = self.civ(key.0).age.max(self.civ(key.1).age) as f64;
        1.0 + 0.2 * (age - 3.0).clamp(0.0, 3.0)
    }

    /// Share of people who survive a captured region: 0.88 early, 0.8 in the modern age.
    pub fn war_survival(&self, winner: u16) -> f64 {
        0.88 - 0.0267 * (self.civ(winner).age as f64 - 2.0).clamp(0.0, 3.0)
    }

    /// How much of its protection a wall keeps against the attacker's guns.
    pub fn wall_keeps(&self, attacker: u16) -> f64 {
        1.0 - 0.1 * (f64::from(self.arms_level(attacker)) - 6.0).clamp(0.0, 7.0)
    }

    /// Remembers that a realm lost its capital, for revenge.
    pub fn note_lost_capital(&mut self, loser: u16, winner: u16, place: &str) {
        let year = self.year;
        self.warfare
            .grudges
            .insert(loser, (winner, year, place.to_owned()));
    }

    /// A new realm starts one step behind the best of its neighbors, which is its parent.
    fn inherit_arms(&mut self, id: u16) {
        let best = self.contact_levels(id).into_iter().max().unwrap_or(0);
        let mut level = best.saturating_sub(1);
        while level > 0 && self.civ(id).knowledge < KINDS[level as usize - 1].knowledge {
            level -= 1;
        }
        self.warfare.arms[id as usize] = level;
    }

    /// Levels of the realms that border this one.
    fn contact_levels(&self, id: u16) -> Vec<u8> {
        self.contacts_of(id)
            .into_iter()
            .filter(|&other| self.is_alive(other) && self.arms_level(other) > 0)
            .map(|other| self.arms_level(other))
            .collect()
    }

    /// Whether the knowledge for a kind is there, with gunpowder helping.
    fn knows_enough(&self, id: u16, level: u8) -> bool {
        let civ = self.civ(id);
        let help = if civ.path == path::GUNPOWDER && matches!(level, 7 | 8) {
            0.3
        } else {
            0.0
        };
        civ.knowledge >= KINDS[level as usize - 1].knowledge - help
    }

    /// Share of the realm's home and the regions around it that is steppe or desert.
    fn steppe_share(&self, id: u16) -> f64 {
        let home = self.civ(id).home;
        let land = &self.world.regions[home as usize];
        let dry = |region: u16| {
            matches!(
                self.world.regions[region as usize].biome,
                biome::STEPPE | biome::DESERT
            )
        };
        let near = land.neighbors.iter().filter(|&&n| dry(n)).count();
        (near + usize::from(dry(home))) as f64 / (land.neighbors.len() + 1) as f64
    }

    fn keeps_horses(&self, id: u16) -> bool {
        let civ = self.civ(id);
        let land = &self.world.regions[civ.home as usize];
        civ.path == path::HORSES
            || self.steppe_share(id) > 0.0
            || std::iter::once(&civ.home)
                .chain(land.neighbors.iter())
                .any(|&region| self.has_good(region, Good::Horses))
    }

    /// Maybe takes up a new kind of war, by invention, by copying a neighbor or under fire.
    fn advance_arms(&mut self, id: u16) {
        let level = self.arms_level(id);
        let enemies: Vec<u16> = self
            .contacts_of(id)
            .into_iter()
            .filter(|&other| self.status_between(id, other) == status::WAR)
            .collect();
        let at_war = !enemies.is_empty();
        let theirs = self.contact_levels(id).into_iter().max().unwrap_or(0);
        let mut reachable = level;
        let mut next = None;
        for step in level + 1..=KINDS.len() as u8 {
            if !self.knows_enough(id, step) {
                break;
            }
            reachable = step;
            let can_invent = !KINDS[step as usize - 1].horses || self.keeps_horses(id);
            if next.is_none() && can_invent {
                next = Some(step);
            }
        }
        if reachable == level {
            return;
        }
        let copied = theirs > level;
        let (target, odds) = if copied {
            // Neighbors sell horses and teach drill, so copying needs no herds.
            let copy = reachable.min(theirs);
            (copy, if at_war { 0.2 } else { 0.07 })
        } else if let Some(step) = next {
            let mut odds = 0.01;
            if at_war {
                odds *= 2.0;
            }
            if KINDS[step as usize - 1].horses {
                odds *= 1.0 + 3.0 * self.steppe_share(id).min(1.0);
            }
            (step, odds)
        } else {
            return;
        };
        if target > level && self.dice.warfare.chance(odds) {
            self.take_up(id, target, copied);
        }
    }

    fn take_up(&mut self, id: u16, level: u8, copied: bool) {
        self.warfare.arms[id as usize] = level;
        let index = level as usize - 1;
        self.warfare.adopters[index] += 1;
        let count = self.warfare.adopters[index];
        if count > LOGGED {
            return;
        }
        let (name, home) = (self.civ(id).name.clone(), self.civ(id).home);
        let what = KINDS[index].name;
        let text = if count == 1 {
            match self.dice.warfare.below(3) {
                0 => format!("*{name}* was the first to fight with {what}."),
                1 => format!("The first {what} took the field for *{name}*."),
                _ => format!("*{name}* armed its soldiers with {what} for the first time."),
            }
        } else if copied {
            match self.dice.warfare.below(3) {
                0 => format!("*{name}* took up {what}, copying its neighbors."),
                1 => format!("The army of *{name}* took up {what} as well."),
                _ => format!("{what} reached the army of *{name}*."),
            }
        } else {
            match self.dice.warfare.below(2) {
                0 => format!("*{name}* fielded {what} of its own."),
                _ => format!("*{name}* found its own way to {what}."),
            }
        };
        let text = capital(&text);
        let first = count == 1;
        let id_event = self.log(event::DISCOVERY, &[id], home, first, text);
        if first && (index == CANNON || index == TANKS) {
            self.mark_epoch(id_event);
        }
    }

    pub fn warfare_effect(&self, civ: u16) -> Effect {
        if self.civ(civ).stage == 0 {
            return Effect::NONE;
        }
        let mut effect = Effect::NONE;
        let theirs = self.contact_levels(civ);
        if !theirs.is_empty() {
            let average = theirs.iter().map(|&l| f64::from(l)).sum::<f64>() / theirs.len() as f64;
            let gap = f64::from(self.arms_level(civ)) - average;
            effect.arms *= 1.0 + (0.15 * gap).clamp(-0.2, 0.35);
        }
        // Realms at the edge of the steppe breed horse peoples and big empires.
        if matches!(self.civ(civ).age, 1 | 2) {
            let bonus = 0.2 * (2.0 * self.steppe_share(civ)).min(1.0);
            effect.arms *= 1.0 + bonus;
            effect.governs *= 1.0 + bonus;
        }
        effect
    }

    /// Why a war starts, if the state of the two realms gives a reason. Then, now and then, says so.
    pub fn cause_line(
        &mut self,
        attacker: u16,
        defender: u16,
        focus: u16,
        war: &str,
    ) -> Option<String> {
        let (a, d) = (
            self.civ(attacker).name.clone(),
            self.civ(defender).name.clone(),
        );
        let (fa, fd) = (self.civ(attacker).faith, self.civ(defender).faith);
        let warmth = self
            .pacts
            .get(&crate::diplomacy::pair(attacker, defender))
            .map_or(0.0, |pact| pact.warmth);
        let grudge = self.warfare.grudges.get(&attacker).cloned();
        let goods = self.goods_of(focus);
        let place = self.region_name(focus).to_owned();
        let revenge = grudge.filter(|g| g.0 == defender && self.year - g.1 < 90);
        // Gods are called on less often once states grow modern.
        let odds = if self.civ(attacker).age <= 3 {
            0.3
        } else {
            0.06
        };
        let holy = fa != 0 && fd != 0 && fa != fd && self.dice.warfare.chance(odds);
        let options: [&str; 3];
        let town;
        let good;
        if let Some((_, _, lost)) = revenge {
            town = lost;
            options = [
                "*{a}* declared war on *{d}* to avenge the fall of *{t}*.",
                "*{a}* marched on *{d}* to take revenge for *{t}*.",
                "*{a}* never forgave the loss of *{t}*, and the {w} began.",
            ];
            good = String::new();
        } else if holy {
            town = String::new();
            good = String::new();
            options = [
                "*{a}* called a holy war against the faith of *{d}*.",
                "*{a}* declared a holy war on *{d}*, and its priests blessed the host.",
                "The priests of *{a}* called for war on *{d}*, and the {w} began.",
            ];
        } else if (-0.86..-0.74).contains(&warmth) {
            town = String::new();
            good = String::new();
            options = [
                "*{a}* pressed a claim to the throne of *{d}* by force.",
                "*{d}* refused the claim of *{a}* to its crown, and war followed.",
                "*{a}* went to war over the succession to the crown of *{d}*.",
            ];
        } else {
            let first = goods.first()?;
            town = String::new();
            good = first.to_lowercase();
            options = [
                "*{a}* went to war with *{d}* for the {g} of {p}.",
                "*{a}* marched on *{d}* to seize the {g} of {p}.",
                "*{a}* fought *{d}* over the {g} of {p}, and the {w} began.",
            ];
        }
        if !self.dice.warfare.chance(0.5) {
            return None;
        }
        let template = *self.dice.warfare.pick(&options);
        Some(
            template
                .replace("{a}", &a)
                .replace("{d}", &d)
                .replace("{t}", &town)
                .replace("{g}", &good)
                .replace("{p}", &place)
                .replace("{w}", war),
        )
    }

    /// A text for a war event that fits the winner's age of war. None in the early ages,
    /// where war.rs keeps its own lines.
    pub fn war_line(&mut self, line: Line, winner: u16, fields: &Fields) -> Option<String> {
        let era = self.war_era(winner);
        if era == 0 {
            return None;
        }
        let template = *self.dice.warfare.pick(lines(line, era));
        Some(
            template
                .replace("{a}", fields.a)
                .replace("{d}", fields.d)
                .replace("{p}", fields.place)
                .replace("{n}", fields.war)
                .replace("{y}", &fields.years.to_string()),
        )
    }
}

fn capital(text: &str) -> String {
    let mut chars = text.chars();
    chars.next().map_or_else(String::new, |first| {
        first.to_uppercase().chain(chars).collect()
    })
}

/// Texts per kind of line and era 1 (medieval) to 5 (drones). `{p}` in capture lines is a town.
fn lines(line: Line, era: u8) -> &'static [&'static str] {
    match (line, era) {
        (Line::Declare, 1) => &[
            "*{a}* raised its banners against *{d}*, and knights rode out.",
            "*{a}* summoned its lords and invaded *{d}*.",
            "*{a}* sent its horse archers across the border of *{d}*.",
            "*{a}* made siege plans against *{d}*, and the {n} began.",
        ],
        (Line::Declare, 2) => &[
            "*{a}* sent its fleets and cannon against *{d}*.",
            "*{a}* sent its musketeers against *{d}*, and the {n} began.",
            "*{a}* declared war on *{d}*, and its ships left port.",
            "*{a}* laid claim to {p} and opened fire on *{d}*.",
        ],
        (Line::Declare, 3) => &[
            "*{a}* mobilized by rail and marched on *{d}*.",
            "*{a}* declared war on *{d}*, and a long front opened near {p}.",
            "*{a}* sent its riflemen against *{d}*, and the {n} began.",
            "The armies of *{a}* dug in along the border of *{d}* near {p}.",
        ],
        (Line::Declare, 4) => &[
            "*{a}* struck *{d}* with tanks and bombers.",
            "*{a}* attacked *{d}* from the air, and the {n} began.",
            "*{a}* declared war on *{d}*, and its armor crossed near {p}.",
            "*{a}* bombed the cities of *{d}* and sent in its tanks.",
        ],
        (Line::Declare, _) => &[
            "*{a}* opened with a cyber attack on *{d}*, then sent in drones.",
            "*{a}* knocked out the networks of *{d}* and sent drones over {p}.",
            "*{a}* declared war on *{d}*, and missiles fell near {p}.",
            "*{a}* hit *{d}* with drones and cyber strikes, and the {n} began.",
        ],
        (Line::Capture, 1) => &[
            "*{a}* took *{p}* from *{d}* after a short siege.",
            "Knights of *{a}* overran *{p}*, held by *{d}*.",
            "The garrison of *{p}* yielded to *{a}*.",
        ],
        (Line::Capture, 2) => &[
            "Musketeers of *{a}* took *{p}* from *{d}*.",
            "*{a}* landed troops and seized *{p}*.",
            "*{d}* lost *{p}* to a fleet of *{a}*.",
        ],
        (Line::Capture, 3) => &[
            "*{a}* took *{p}* from *{d}* by rail and rifle.",
            "The front moved, and *{p}* fell to *{a}*.",
            "*{d}* lost *{p}* in a long offensive of *{a}*.",
        ],
        (Line::Capture, 4) => &[
            "Tanks of *{a}* rolled into *{p}*, and *{d}* lost it.",
            "*{a}* bombed and took *{p}* from *{d}*.",
            "*{p}* fell to an armored thrust of *{a}*.",
        ],
        (Line::Capture, _) => &[
            "Drones and cyber attacks cleared the way, and *{a}* took *{p}*.",
            "*{p}* fell to *{a}* after its defenses went dark.",
            "*{a}* seized *{p}* from *{d}* in a quick strike.",
        ],
        (Line::Siege, 1) => &[
            "*{p}* fell to *{a}* after a siege of its walls.",
            "*{a}* starved out the castle of *{p}*, held by *{d}*.",
            "Siege towers of *{a}* took the walls of *{p}*.",
        ],
        (Line::Siege, 2) => &[
            "Cannon of *{a}* broke the walls of *{p}*.",
            "*{p}* surrendered to *{a}* under the guns of its fleet.",
            "*{a}* bombarded *{p}* until *{d}* gave it up.",
        ],
        (Line::Siege, 3) => &[
            "*{a}* shelled *{p}* for weeks before *{d}* withdrew.",
            "*{p}* fell to *{a}* after a siege behind the trench lines.",
            "Heavy guns of *{a}* leveled the walls of *{p}*.",
        ],
        (Line::Siege, 4) => &[
            "*{a}* bombed *{p}* from the air until *{d}* gave way.",
            "*{p}* was encircled by *{a}* and surrendered.",
            "After weeks of air raids, *{p}* fell to *{a}*.",
        ],
        (Line::Siege, _) => &[
            "*{a}* cut *{p}* off with missiles and drones until it fell.",
            "*{p}* lost its power and its networks, and fell to *{a}*.",
            "*{d}* could not hold *{p}* against the drone swarms of *{a}*.",
        ],
        (Line::Capital, 1) => &[
            "*{p}*, capital of *{d}*, fell to *{a}* after a siege.",
            "*{a}* stormed *{p}*, and the court of *{d}* fled.",
            "The castle at *{p}* fell, and *{d}* lost its capital to *{a}*.",
        ],
        (Line::Capital, 2) => &[
            "Cannon of *{a}* shattered *{p}*, capital of *{d}*.",
            "*{p}*, seat of *{d}*, fell to the fleet of *{a}*.",
            "*{a}* took *{p}*, and the court of *{d}* fled.",
        ],
        (Line::Capital, 3) => &[
            "*{p}*, capital of *{d}*, fell to *{a}* after a long front.",
            "*{a}* entered *{p}* by rail, and the government of *{d}* fled.",
            "*{d}* lost its capital *{p}* to the armies of *{a}*.",
        ],
        (Line::Capital, 4) => &[
            "Tanks of *{a}* reached *{p}*, and the government of *{d}* fled.",
            "*{p}*, capital of *{d}*, fell to *{a}* after air raids.",
            "*{a}* took the capital *{p}*, and *{d}* lost its government.",
        ],
        (Line::Capital, _) => &[
            "*{p}*, capital of *{d}*, fell to *{a}* after a cyber strike.",
            "*{a}* took *{p}* in days, and the government of *{d}* fled.",
            "*{d}* lost its capital *{p}* to drones and troops of *{a}*.",
        ],
        (Line::Conquest, 1) => &[
            "*{a}* conquered *{d}* and took its castles and land.",
            "*{d}* fell to *{a}* after {y} years.",
            "*{a}* took the last fortress of *{d}*, and the realm ended.",
        ],
        (Line::Conquest, 2) => &[
            "*{a}* took the last port of *{d}* and ended the realm.",
            "*{d}* fell to the guns of *{a}* after {y} years.",
            "*{d}* was divided and absorbed by *{a}*.",
        ],
        (Line::Conquest, 3) => &[
            "*{d}* collapsed under the armies of *{a}* and was annexed.",
            "*{a}* annexed *{d}* after its armies broke.",
            "After {y} years, *{d}* surrendered to *{a}*.",
        ],
        (Line::Conquest, 4) => &[
            "*{a}* occupied all of *{d}*, which ceased to exist.",
            "*{d}* was overrun by *{a}* and annexed.",
            "After {y} years, *{d}* surrendered to *{a}* and was annexed.",
        ],
        (Line::Conquest, _) => &[
            "*{a}* occupied *{d}* within days, and the state ceased to be.",
            "*{d}* was annexed by *{a}* after a quick campaign.",
            "*{d}* capitulated to *{a}* after {y} years.",
        ],
        (Line::Win, 1) => &[
            "*{d}* sued for peace, and *{a}* kept the border castles.",
            "*{a}* won the {n} against *{d}* and kept its castles.",
            "*{a}* won the {n}, and *{d}* paid tribute.",
        ],
        (Line::Win, 2) => &[
            "*{d}* signed a treaty ceding lands to *{a}* after the {n}.",
            "*{a}* won the {n} against *{d}* and kept its conquests.",
            "*{d}* sued for peace after the guns and fleets of *{a}* took its land.",
        ],
        (Line::Win, 3) => &[
            "*{a}* won the {n}, and *{d}* signed an armistice.",
            "*{d}* accepted a treaty after the {n}, ceding land to *{a}*.",
            "The front stopped, and *{a}* kept what it had taken from *{d}*.",
        ],
        (Line::Win, 4) => &[
            "*{d}* surrendered after the {n}, and *{a}* kept its conquests.",
            "*{a}* won the {n} against *{d}* and dictated terms.",
            "A ceasefire ended the {n}, with *{a}* holding the land it took from *{d}*.",
        ],
        (Line::Win, _) => &[
            "*{a}* won the {n}, and *{d}* accepted its terms.",
            "*{d}* signed away land to *{a}* after the {n}.",
            "*{d}* sued for peace after the drone strikes of *{a}*.",
        ],
        (Line::Draw, 1) => &[
            "*{a}* and *{d}* agreed a truce after {y} years of sieges.",
            "The lords of *{a}* and *{d}* made peace, tired of the {n}.",
            "The {n} ended in a truce between *{a}* and *{d}*.",
        ],
        (Line::Draw, 2) => &[
            "*{a}* and *{d}* signed a treaty ending the {n}.",
            "After {y} years of cannon and sail, *{a}* and *{d}* made peace.",
            "The {n} ended in a draw between *{a}* and *{d}*.",
        ],
        (Line::Draw, 3) => &[
            "*{a}* and *{d}* signed an armistice after {y} years of war.",
            "The front froze, and *{a}* and *{d}* made peace.",
            "The {n} ended in a stalemate between *{a}* and *{d}*.",
        ],
        (Line::Draw, 4) => &[
            "A ceasefire ended the {n} between *{a}* and *{d}*.",
            "*{a}* and *{d}* accepted a ceasefire after {y} years.",
            "The {n} ended in exhaustion, and *{a}* and *{d}* made peace.",
        ],
        (Line::Draw, _) => &[
            "*{a}* and *{d}* agreed a ceasefire after {y} years.",
            "Talks ended the {n} between *{a}* and *{d}*.",
            "The {n} stalled, and *{a}* and *{d}* stopped fighting.",
        ],
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    fn history(seed: u32) -> History {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        let _ = namer.world();
        let world = World::generate(&mut Rng::new(seed, Stream::Terrain), &mut namer);
        History::new(seed, world, namer)
    }

    /// Highest kind a realm knows enough for.
    fn eligible(history: &History, id: u16) -> u8 {
        let knowledge = history.civ(id).knowledge;
        KINDS
            .iter()
            .take_while(|k| knowledge >= k.knowledge - 0.3)
            .count() as u8
    }

    #[test]
    fn levels_hold_and_wars_stay_short() {
        for seed in [3, 11] {
            let mut history = history(seed);
            let mut seen: BTreeMap<u16, u8> = BTreeMap::new();
            let (mut best, mut checked) = (0.0_f64, 0);
            for _ in 0..5_500 {
                history.tick();
                for id in history.realms() {
                    best = best.max(history.civ(id).knowledge);
                    let level = history.arms_level(id);
                    match seen.insert(id, level) {
                        Some(before) => assert!(level >= before, "level fell, civ {id}"),
                        None => {
                            // Realms that raised their neighbors' levels in the same year may be a step ahead.
                            let top = history.contact_levels(id).into_iter().max().unwrap_or(0);
                            let wanted = top.min(eligible(&history, id));
                            assert!(
                                level + 2 >= wanted,
                                "civ {id} born at {level}, wanted {wanted}"
                            );
                        }
                    }
                }
                for pact in history.pacts.values() {
                    if let Some(war) = &pact.war {
                        assert!(history.year - war.started <= 60, "war too long");
                    }
                }
                // Only what wars say about themselves.
                let wars = history.take_changes().events.into_iter();
                for event in wars.filter(|e| e.kind == event::WAR) {
                    let text = &event.text;
                    assert!(!text.contains("cannon") || best >= 2.5, "{text}");
                    // Whole words, because names like Altankhot have a tank in them too.
                    let modern = text.contains("air raid")
                        || text.split(|c: char| !c.is_alphabetic()).any(|word| {
                            ["tank", "tanks", "plane", "planes", "bombed", "bombers"]
                                .contains(&word)
                        });
                    assert!(!modern || best >= 4.8, "{text}");
                    checked += 1;
                }
            }
            assert!(checked > 100);
        }
    }
}
