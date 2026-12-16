//! Knowledge grows, spreads between neighbors and can be lost. It decides each civ's age.

use crate::{
    contract::{age, event, stage, status},
    effects::Effect,
    history::History,
};

/// Level at which each discovery is made, and how the log describes it.
pub const DISCOVERIES: [(f64, &str); 11] = [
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
];
const HIGHEST: f64 = 7.99;
const TRIBAL_LIMIT: f64 = 0.50;
/// A civ falls back an age only once it is this far below the line.
const SLACK: f64 = 0.12;

fn age_for(knowledge: f64) -> u8 {
    (knowledge.max(0.0) as u8).min(age::SPACE)
}

impl History {
    pub fn ages_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    pub fn spread_knowledge(&mut self) {
        let realms = self.realms();
        let total: f64 = realms.iter().map(|&id| self.civ(id).knowledge).sum();
        let usual = total / (realms.len().max(1) as f64);
        for id in self.alive.clone() {
            self.learn(id, usual);
        }
        for id in self.realms() {
            self.change_age(id);
            self.name_discoveries(id);
        }
        self.teach_regions();
    }

    /// `usual` is the average knowledge of all realms.
    fn learn(&mut self, id: u16, usual: f64) {
        let civ = self.civ(id);
        let mut gain = 0.0;
        if civ.stage == stage::TRIBE {
            let settled = self.settlements[civ.capital as usize].size > 0;
            let fertile = (self.world.regions[civ.home as usize].fertility / 14.0).min(1.3);
            gain += if settled {
                0.00075 * fertile * civ.vigor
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
            gain += pace / alone * (0.55 + 0.75 * crowd) * calm * civ.vigor;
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
                gain += rate * ahead * (1.0 + 4.0 * (civ.knowledge - 2.0).max(0.0));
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
        // Without towns and rulers, a people can only keep so much alive.
        let most = if civ.stage == stage::TRIBE {
            TRIBAL_LIMIT
        } else {
            HIGHEST
        };
        civ.knowledge = civ.knowledge.clamp(0.0, most);
    }

    fn change_age(&mut self, id: u16) {
        let civ = self.civ(id);
        let (now, fitting) = (civ.age, age_for(civ.knowledge));
        let (name, home) = (civ.name.clone(), civ.home);
        if fitting > now {
            self.civ_mut(id).age = fitting;
            let text = if fitting == age::ANCIENT {
                match self.dice.learning.below(2) {
                    0 => format!("*{name}* entered the Ancient Age with bronze working."),
                    _ => format!(
                        "Smiths in *{name}* cast the first bronze. The Ancient Age began there."
                    ),
                }
            } else if fitting > age::MEDIEVAL {
                let mark = [
                    "Its ships now cross the open ocean",
                    "Steam and coal drive its mills",
                    "Engines and electric light fill its cities",
                    "Its people share one great web of knowledge",
                    "Its rockets leave the sky behind",
                ][fitting as usize - 3];
                format!("*{name}* entered a new age. {mark}.")
            } else {
                match self.dice.learning.below(2) {
                    0 => format!("*{name}* entered the Medieval Age under its first knights."),
                    _ => {
                        format!("Lords and castles now rule *{name}*. Its Medieval Age has begun.")
                    }
                }
            };
            let event = self.log(event::DISCOVERY, &[id], home, true, text);
            self.mark_key(id, event);
        } else if age_for(civ.knowledge + SLACK) < now {
            self.civ_mut(id).age = now - 1;
            let text = match self.dice.learning.below(2) {
                0 => format!("Old crafts were forgotten as *{name}* sank into a dark age."),
                _ => format!("The archives of *{name}* burned, and a dark age followed."),
            };
            let event = self.log(event::COLLAPSE, &[id], home, true, text);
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
        match self.discoveries[next] {
            1 => {
                let text = format!("*{name}* was the first to {skill}.");
                self.log(event::DISCOVERY, &[id], home, true, text);
            }
            2 | 3 => {
                let text = format!("*{name}* learned to {skill}.");
                self.log(event::DISCOVERY, &[id], home, false, text);
            }
            _ => {}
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
