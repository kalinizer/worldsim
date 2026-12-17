//! The other gods: each has a character, acts now and then, remembers what the
//! player did, and comes to the table every 200 years. Also the player's servant
//! and the disasters a god can see coming.

use serde::Serialize;

use super::{Boon, Gods, PLAYER, Push, acts, acts::act, soul};
use crate::{
    contract::{event, land_state, status},
    diplomacy::year_text,
    history::History,
};

const N: Push = Push::NONE;
const COUNCIL: i32 = 200;

pub struct Nature {
    pub name: &'static str,
    pub note: &'static str,
    /// Acts it likes. Repeated ones are likelier.
    likes: &'static [u8],
    /// Years between two acts, at least and at most.
    rest: (i32, i32),
    /// What it feels for anyone, before they do anything.
    warmth: f64,
}

/// The order is part of saved games: only add at the end.
pub const NATURES: [Nature; 10] = [
    Nature {
        name: "the Builder",
        note: "Loves walls, roads and order.",
        likes: &[act::CALM, act::SHIELD, act::TEACH, act::DREAM],
        rest: (25, 60),
        warmth: 0.1,
    },
    Nature {
        name: "the Wolf",
        note: "Loves the strong and leaves the weak.",
        likes: &[act::COURAGE, act::COURAGE, act::NIGHTMARE, act::DREAM],
        rest: (18, 45),
        warmth: -0.25,
    },
    Nature {
        name: "the Merchant",
        note: "Trades in favors and always keeps count.",
        likes: &[act::HARVEST, act::STORM, act::DREAM],
        rest: (25, 55),
        warmth: 0.1,
    },
    Nature {
        name: "the Gardener",
        note: "Thinks in centuries and hates haste.",
        likes: &[act::SPRING, act::HARVEST, act::CHILDREN, act::CALM],
        rest: (60, 130),
        warmth: 0.25,
    },
    Nature {
        name: "the Gambler",
        note: "Doubles every stake.",
        likes: &[
            act::SIGN,
            act::TEACH,
            act::CURSE,
            act::COURAGE,
            act::HARVEST,
        ],
        rest: (10, 70),
        warmth: 0.0,
    },
    Nature {
        name: "the Mourner",
        note: "Collects the dead and fears nothing.",
        likes: &[act::HEAL, act::CALM, act::CURSE],
        rest: (30, 80),
        warmth: 0.05,
    },
    Nature {
        name: "the Child",
        note: "Acts on whims. Dangerous by accident.",
        likes: &[act::SIGN, act::SIGN, act::CHILDREN, act::FLOOD, act::QUAKE],
        rest: (12, 50),
        warmth: 0.15,
    },
    Nature {
        name: "the Archivist",
        note: "Never acts and knows everything.",
        likes: &[],
        rest: (400, 900),
        warmth: 0.0,
    },
    Nature {
        name: "the Storm",
        note: "Cannot do anything gently.",
        likes: &[act::STORM, act::FLOOD, act::DROUGHT, act::COURAGE],
        rest: (30, 70),
        warmth: -0.15,
    },
    Nature {
        name: "the Mirror",
        note: "Does whatever you did last.",
        likes: &[],
        rest: (20, 40),
        warmth: 0.0,
    },
];

pub mod offer {
    pub const PACT: u8 = 0;
    pub const HELP: u8 = 1;
    pub const BET: u8 = 2;
    pub const SELL: u8 = 3;
    pub const SECRET: u8 = 4;
    pub const ORPHANS: u8 = 5;
    /// Not from a god: what to do with someone who broke a law. `a` is the civ, `b` the law.
    pub const PARDON: u8 = 6;
    pub const PUNISH: u8 = 7;
}

#[derive(Clone, Debug, Serialize)]
pub struct Offer {
    pub id: u32,
    pub god: usize,
    pub kind: u8,
    pub text: String,
    pub cost: f64,
    pub until: i32,
    pub taken: bool,
    /// The two realms a bet is about, the first one being the player's.
    pub a: u16,
    pub b: u16,
    pub done: bool,
}

impl History {
    /// Six other tribes have a god of their own.
    pub(super) fn add_rivals(&mut self, gods: &mut Gods) {
        let flock = gods.gods[PLAYER].civ;
        let mut homes: Vec<u16> = self
            .alive
            .iter()
            .copied()
            .filter(|&id| id != flock)
            .collect();
        let mut natures: Vec<u8> = (0..NATURES.len() as u8).collect();
        // Seven gods in all.
        for _ in 0..6 {
            if homes.is_empty() || natures.is_empty() {
                break;
            }
            let civ = homes.swap_remove(gods.dice.below(homes.len() as u32) as usize);
            let nature = natures.swap_remove(gods.dice.below(natures.len() as u32) as usize);
            self.add_god(gods, nature, civ);
            let next = self.year + gods.dice.between(5, 60);
            let god = gods.gods.last_mut().expect("just added");
            god.feeling = NATURES[nature as usize].warmth;
            god.next = next;
        }
    }

    /// The other gods feel something about the player, and now and then they act.
    pub(super) fn move_others(&mut self, gods: &mut Gods) {
        for index in 1..gods.gods.len() {
            if gods.gods[index].ended.is_some() {
                if gods.gods[index].ended == Some(self.year) {
                    self.bury_god(gods, index);
                }
                continue;
            }
            let flock = gods.gods[PLAYER].civ;
            let god = &gods.gods[index];
            let civ = god.civ;
            let nature = &NATURES[god.nature as usize];
            let bond = match (flock, civ) {
                (0, _) | (_, 0) => 0.0,
                _ => match self.status_between(flock, civ) {
                    status::WAR => -0.010,
                    status::RIVAL => -0.003,
                    status::ALLIED => 0.006,
                    status::TRADE => 0.002,
                    _ => 0.0,
                },
            };
            let god = &mut gods.gods[index];
            god.feeling =
                (god.feeling + bond + 0.003 * (nature.warmth - god.feeling)).clamp(-1.0, 1.0);
            if self.year < god.next || civ == 0 {
                continue;
            }
            let (low, high) = nature.rest;
            let rest = gods.dice.between(low, high);
            let god = &mut gods.gods[index];
            god.next = self.year + rest;
            let (feeling, pact, nature_id) = (god.feeling, god.pact > self.year, god.nature);
            let met = flock != 0 && (self.contacts_of(flock).contains(&civ) || self.furthest >= 3);
            let (kind, target, choice) = if nature_id == 9 {
                // The Mirror does to its own people, or to yours, what you did last.
                let last = gods
                    .deeds
                    .iter()
                    .rev()
                    .find(|d| d.god == PLAYER && mirrors(d.act));
                match last {
                    Some(deed) if deed.civ != 0 && deed.civ != flock => {
                        (deed.act, u32::from(flock), deed.choice)
                    }
                    Some(deed) => (deed.act, u32::from(civ), deed.choice),
                    None => continue,
                }
            } else if feeling < -0.45 && met && !pact && gods.dice.chance(0.40) {
                let angry = [act::NIGHTMARE, act::STORM, act::DROUGHT, act::CURSE];
                (*gods.dice.pick(&angry), u32::from(flock), 0)
            } else if feeling > 0.5 && met && gods.dice.chance(0.25) {
                (act::HARVEST, u32::from(flock), 0)
            } else {
                let likes = NATURES[nature_id as usize].likes;
                if likes.is_empty() {
                    continue;
                }
                let kind = *gods.dice.pick(likes);
                let choice = match kind {
                    act::DREAM => match nature_id {
                        1 => 1,
                        2 => 4,
                        _ => 5,
                    },
                    act::SIGN => gods.dice.below(7),
                    act::TEACH => {
                        let known = self.civ(civ).knowledge;
                        match crate::learning::DISCOVERIES
                            .iter()
                            .position(|d| d.0 > known)
                        {
                            Some(next) => next as u32,
                            None => continue,
                        }
                    }
                    _ => 0,
                };
                let foe = self.foe_of(civ);
                let target = match kind {
                    act::NIGHTMARE | act::STORM | act::DROUGHT | act::CURSE => match foe {
                        Some(foe) if !(pact && foe == flock) => foe,
                        _ => continue,
                    },
                    act::FLOOD | act::QUAKE => {
                        // Not always where it meant to.
                        let civ = foe.filter(|&f| !(pact && f == flock)).unwrap_or(civ);
                        self.civ(civ).home
                    }
                    act::SHIELD | act::SPRING => self.civ(civ).home,
                    _ => civ,
                };
                (kind, u32::from(target), choice)
            };
            let kind = if acts::kind_of(kind).is_some() {
                kind
            } else {
                continue;
            };
            // A jealous god waits until its people know yours.
            let outcome = self.perform(gods, index, kind, target, choice);
            let hits_you = outcome.done && outcome.took && target == u32::from(flock) && flock != 0;
            if hits_you && civ != flock {
                let name = gods.gods[index].name.clone();
                let known = acts::kind_of(kind).expect("checked").name.to_lowercase();
                let deed = gods.deeds.last_mut().expect("just done");
                deed.text = format!(
                    "{name}, {}, did this to your people: {known}. {}",
                    NATURES[nature_id as usize].name, outcome.text
                );
            }
        }
    }

    fn foe_of(&self, civ: u16) -> Option<u16> {
        let wars = self.wars_of(civ);
        wars.first().copied().or_else(|| {
            self.contacts_of(civ)
                .into_iter()
                .find(|&n| self.status_between(civ, n) == status::RIVAL)
        })
    }

    fn bury_god(&mut self, gods: &mut Gods, index: usize) {
        let name = gods.gods[index].name.clone();
        self.log(
            event::RELIGION,
            &[],
            0,
            true,
            format!("The last person who prayed to *{name}* died, and so did the god."),
        );
    }

    // ---- The table of gods ----

    pub(super) fn hold_council(&mut self, gods: &mut Gods) {
        if self.year < gods.next_council {
            return;
        }
        gods.next_council = self.year + COUNCIL;
        let flock = gods.gods[PLAYER].civ;
        if flock == 0 || !gods.rivals() || gods.gods[PLAYER].ended.is_some() {
            return;
        }
        for index in 1..gods.gods.len() {
            let god = &gods.gods[index];
            if god.ended.is_some() {
                continue;
            }
            let (feeling, civ, name) = (god.feeling, god.civ, god.name.clone());
            let people = if civ == 0 {
                String::new()
            } else {
                self.civ(civ).name.clone()
            };
            let until = self.year + COUNCIL;
            let trusted = gods.broken_pacts == 0;
            let (kind, cost, text, a, b) = match god.nature {
                7 => (
                    offer::SECRET,
                    8.0,
                    format!(
                        "{name}: \"I know the year of the next great disaster. Eight favor. I never lie.\""
                    ),
                    0,
                    0,
                ),
                4 => match self.open_war(gods) {
                    Some((a, b)) => {
                        let (x, y) = (self.civ(a).name.clone(), self.civ(b).name.clone());
                        (
                            offer::BET,
                            15.0,
                            format!(
                                "{name}: \"{x} and {y} are at war. Fifteen says {y} ends up larger. You take {x}.\""
                            ),
                            a,
                            b,
                        )
                    }
                    None => continue,
                },
                _ if feeling > 0.25 && civ != 0 && gods.dice.chance(0.6) => (
                    offer::HELP,
                    10.0,
                    format!(
                        "{name}: \"Ten favor, and my rain falls on your people too, for forty years.\""
                    ),
                    0,
                    0,
                ),
                _ if feeling > -0.6 && civ != 0 && trusted && god.pact <= self.year => (
                    offer::PACT,
                    5.0,
                    format!(
                        "{name}: \"Let us leave each other's people alone for two hundred years.\""
                    ),
                    0,
                    0,
                ),
                2 => (
                    offer::SELL,
                    0.0,
                    format!(
                        "{name}: \"Twenty-five favor for you, if your next ten harvests are mine.\""
                    ),
                    0,
                    0,
                ),
                _ if civ != 0 && feeling < -0.6 => continue,
                _ if civ == 0 => (
                    offer::ORPHANS,
                    12.0,
                    format!(
                        "{name}: \"I have no people left. Take those who still pray to me, and be kind.\""
                    ),
                    0,
                    0,
                ),
                _ => continue,
            };
            debug_assert!(!text.contains("  "), "{people}");
            gods.offers.push(Offer {
                id: gods.next_offer,
                god: index,
                kind,
                text,
                cost,
                until,
                taken: false,
                a,
                b,
                done: false,
            });
            gods.next_offer += 1;
        }
    }

    /// A war between two realms that are not the player's.
    fn open_war(&self, gods: &Gods) -> Option<(u16, u16)> {
        let flock = gods.gods[PLAYER].civ;
        self.pacts
            .iter()
            .find(|(key, pact)| pact.war.is_some() && key.0 != flock && key.1 != flock)
            .map(|(&key, _)| key)
    }

    pub(super) fn accept(&mut self, gods: &mut Gods, id: u32) -> acts::Outcome {
        let year = self.year;
        let Some(at) = gods.offers.iter().position(|o| o.id == id) else {
            return acts::Outcome::default();
        };
        gods.offers[at].taken = true;
        let offer = gods.offers[at].clone();
        if matches!(offer.kind, offer::PARDON | offer::PUNISH) {
            let text = self.judge(gods, offer.kind == offer::PARDON, offer.a, offer.b);
            return acts::Outcome {
                done: true,
                took: true,
                text,
            };
        }
        let flock = gods.gods[PLAYER].civ;
        let name = gods.gods[offer.god].name.clone();
        let mut boon = |name: &'static str, years: i32, push: Push| {
            if flock != 0 {
                gods.boons.push(Boon {
                    god: PLAYER,
                    deed: 0,
                    name,
                    civ: flock,
                    region: 0,
                    until: year + years,
                    push,
                });
            }
        };
        let done = offer.kind != offer::BET;
        let text = match offer.kind {
            offer::PACT => {
                gods.gods[offer.god].pact = year + COUNCIL;
                gods.gods[offer.god].feeling = (gods.gods[offer.god].feeling + 0.15).min(1.0);
                format!(
                    "You and {name} will leave each other's people alone until {}.",
                    year_text(year + COUNCIL)
                )
            }
            offer::HELP => {
                boon("Borrowed rain", 40, Push { food: 0.12, ..N });
                format!(
                    "The rain of {name} falls on your fields as well. It smells a little different."
                )
            }
            offer::SELL => {
                boon("Sold harvests", 10, Push { food: -0.20, ..N });
                gods.gods[PLAYER].favor = (gods.gods[PLAYER].favor + 25.0).min(super::MOST_FAVOR);
                format!("{name} counted out the favor twice. Ten thin years lie ahead.")
            }
            offer::BET => format!("The bet with {name} stands."),
            offer::SECRET => {
                let secret = self.look_for_omen(gods);
                format!("{name} turned a page. \"{secret}\"")
            }
            _ => {
                let orphan = gods.gods[offer.god].belief.clone();
                for (own, theirs) in gods.gods[PLAYER].belief.iter_mut().zip(orphan) {
                    *own = (*own + theirs).min(1.0);
                }
                gods.gods[offer.god].ended = Some(year);
                gods.nudge(soul::OPENNESS, 0.1);
                format!(
                    "{name} thanked you, and went out like a lamp. Those people pray to you now."
                )
            }
        };
        gods.offers[at].done = done;
        acts::Outcome {
            done: true,
            took: true,
            text,
        }
    }

    pub(super) fn settle_offers(&mut self, gods: &mut Gods) {
        let year = self.year;
        for at in 0..gods.offers.len() {
            let offer = gods.offers[at].clone();
            if !offer.taken || offer.done || offer.kind != offer::BET {
                continue;
            }
            let over = !self.is_alive(offer.a)
                || !self.is_alive(offer.b)
                || self.status_between(offer.a, offer.b) != status::WAR;
            if !over {
                continue;
            }
            let size = |civ: u16| {
                if self.is_alive(civ) {
                    self.civ(civ).regions
                } else {
                    0
                }
            };
            let won = size(offer.a) >= size(offer.b);
            gods.offers[at].done = true;
            let name = gods.gods[offer.god].name.clone();
            let (x, god) = (self.civ(offer.a).name.clone(), &mut gods.gods[PLAYER]);
            let text = if won {
                god.favor = (god.favor + 32.0).min(super::MOST_FAVOR);
                format!("{x} came out of the war larger. {name} paid, and asked for another round.")
            } else {
                format!(
                    "{x} came out of the war smaller. {name} kept your fifteen favor, and smiled."
                )
            };
            gods.deeds.push(super::Deed {
                id: gods.deeds.len() as u32 + 1,
                god: PLAYER,
                year,
                act: act::ACCEPT,
                choice: 0,
                civ: 0,
                region: 0,
                took: won,
                text,
                echoes: Vec::new(),
                nth: None,
            });
        }
        gods.offers
            .retain(|o| o.until > year && !(o.taken && o.done));
    }

    // ---- The servant, and what can be seen coming ----

    pub(super) fn serve_wish(&mut self, gods: &mut Gods) {
        let flock = gods.gods[PLAYER].civ;
        if gods.wish == 0 || flock == 0 || gods.life.is_some() || self.year % 5 != 0 {
            return;
        }
        let land = self.lands_of(flock);
        let dry = land
            .iter()
            .filter(|&&r| self.drought[r as usize] > 0)
            .count()
            * 3
            > land.len();
        let blessed =
            |gods: &Gods, name: &str| gods.boons.iter().any(|b| b.civ == flock && b.name == name);
        let (wanted, kind) = match gods.wish {
            1 => (self.sick(flock), act::HEAL),
            2 => (dry && !blessed(gods, "Blessed harvest"), act::HARVEST),
            _ => (
                self.civ(flock).stability < 0.38 && !blessed(gods, "Calm hearts"),
                act::CALM,
            ),
        };
        if !wanted || gods.gods[PLAYER].favor < 45.0 {
            return;
        }
        let outcome = self.perform(gods, PLAYER, kind, u32::from(flock), 0);
        if outcome.done {
            gods.gods[PLAYER].favor -= 8.0;
            let deed = gods.deeds.last_mut().expect("just done");
            deed.text = format!("Your servant did this while you slept. {}", outcome.text);
        }
    }

    /// Finds the next great disaster and remembers it.
    fn look_for_omen(&mut self, gods: &mut Gods) -> String {
        match self.next_great_disaster() {
            Some((year, plague)) => {
                gods.omen = Some((
                    year,
                    u16::from(plague),
                    gods.omen.is_some_and(|o| o.0 == year && o.2),
                ));
                let what = if plague {
                    "A great plague"
                } else {
                    "A mountain of fire"
                };
                format!("{what} comes around {}.", year_text(year))
            }
            None => "No great disaster is on its way. For once.".to_owned(),
        }
    }

    pub(super) fn foresee(&mut self, gods: &mut Gods, _civ: u16) -> String {
        self.look_for_omen(gods)
    }

    /// When the disaster comes, those who listened are ready.
    pub(super) fn heed_omen(&mut self, gods: &mut Gods) {
        let Some((year, _, warned)) = gods.omen else {
            return;
        };
        if self.year < year {
            return;
        }
        let flock = gods.gods[PLAYER].civ;
        let struck = flock != 0
            && self.lands_of(flock).into_iter().any(|r| {
                self.has_state(r, land_state::PLAGUE) || self.has_state(r, land_state::ASH)
            });
        if struck {
            gods.omen = None;
            if warned {
                gods.boons.push(Boon {
                    god: PLAYER,
                    deed: 0,
                    name: "They were ready",
                    civ: flock,
                    region: 0,
                    until: self.year + 25,
                    push: Push {
                        births: 0.009,
                        stability: 0.08,
                        food: 0.08,
                        ..N
                    },
                });
                gods.gods[PLAYER].fervor = (gods.gods[PLAYER].fervor + 0.25).min(1.0);
                let people = self.civ(flock).name.clone();
                let home = self.civ(flock).home;
                let text = format!(
                    "*{people}* had full cellars when the disaster came. Nobody laughs now."
                );
                let event = self.log(event::RELIGION, &[flock], home, true, text.clone());
                let warning = gods
                    .deeds
                    .iter()
                    .rev()
                    .find(|d| d.act == act::WARN && d.took)
                    .map(|d| d.id);
                if let Some(deed) = warning {
                    gods.echo(deed, self.year, event, text);
                }
            }
        } else if self.year > year + 30 {
            gods.omen = None;
            if warned {
                // It never reached them, and the warning looks silly.
                gods.gods[PLAYER].fervor = (gods.gods[PLAYER].fervor - 0.08).max(0.0);
            }
        }
    }

    /// Places under a god's hand: no plague, no ash, no rubble.
    pub(super) fn keep_shields(&mut self, gods: &Gods) {
        for &(region, _) in &gods.shields {
            self.ruin[region as usize] = self.ruin[region as usize].min(0.05);
            self.cure(region);
        }
    }
}

fn mirrors(kind: u8) -> bool {
    matches!(
        kind,
        act::SIGN
            | act::HARVEST
            | act::CHILDREN
            | act::CALM
            | act::COURAGE
            | act::DROUGHT
            | act::CURSE
            | act::STORM
            | act::NIGHTMARE
    )
}
