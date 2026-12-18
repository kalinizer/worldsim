//! What a god leaves in the world, and what grows out of its hands: an apostle,
//! relics that gain weight, the image people make of it, a ruler who speaks in its
//! voice, the first one who breaks a law out of kindness, and the great trial.

use serde::Serialize;

use super::{Boon, Gods, PLAYER, Push, acts, acts::act, others, others::offer, soul};
use crate::{
    contract::{event, stage},
    history::History,
};

const N: Push = Push::NONE;
/// How long the great trial lasts.
const TRIAL_YEARS: i32 = 60;

/// The one who hears the god clearly.
#[derive(Clone, Debug, Serialize)]
pub struct Apostle {
    pub name: String,
    pub born: i32,
    pub dies: i32,
    pub civ: u16,
    /// 0 to 5, see `MANNERS`.
    pub manner: u8,
}

pub const MANNERS: [&str; 6] = [
    "patient", "blunt", "cheerful", "doubtful", "stern", "gentle",
];

/// A thing that matters more the longer it is remembered.
#[derive(Clone, Debug, Serialize)]
pub struct Relic {
    pub name: String,
    pub deed: u32,
    pub made: i32,
    pub region: u16,
    pub civ: u16,
    /// 0 to 1, grows with every story told about it.
    pub weight: f64,
    pub past: Vec<(i32, String)>,
}

/// A ruler who learned to speak in the god's voice.
#[derive(Clone, Debug, Serialize)]
pub struct Usurper {
    pub name: String,
    pub since: i32,
    pub civ: u16,
    /// 1 when nobody doubts, 0 when it is over.
    pub power: f64,
}

pub const RELICS: [&str; 6] = [
    "A sword of old wood",
    "A cup",
    "A bell",
    "A lamp",
    "A loom",
    "A seed in a box",
];

impl History {
    pub(super) fn call_apostle(&mut self, gods: &mut Gods, civ: u16) -> String {
        let name = gods.namer.person(self.civ(civ).culture);
        let age = gods.dice.between(17, 40);
        let dies = self.year + gods.dice.between(22, 60);
        let manner = gods.dice.below(6) as u8;
        gods.apostle = Some(Apostle {
            name: name.clone(),
            born: self.year - age,
            dies,
            civ,
            manner,
        });
        // Someone who can ask back keeps the image honest.
        gods.image = (gods.image - 0.15).max(0.0);
        let people = &self.civ(civ).name;
        format!(
            "{name}, {age}, {} and from {people}, looked up and said: \"Yes, I can hear you.\"",
            MANNERS[manner as usize]
        )
    }

    pub(super) fn leave_relic(
        &mut self,
        gods: &mut Gods,
        choice: u32,
        civ: u16,
        deed: u32,
    ) -> String {
        let what = RELICS[choice as usize];
        let maker = gods.namer.person(self.civ(civ).culture);
        let region = self.civ(civ).home;
        let place = self.region_name(region).to_owned();
        gods.relics.push(Relic {
            name: format!(
                "{} of {maker}",
                what.split_once(' ').map_or(what, |(_, rest)| rest)
            ),
            deed,
            made: self.year,
            region,
            civ,
            weight: 0.08,
            past: vec![(
                self.year,
                format!("Made in {place} by {maker}, who never explained it."),
            )],
        });
        format!("{maker} found the making of it in a dream. {what}, nothing special. Not yet.")
    }

    /// Takes in the pain and the stories of a people that is gone.
    pub(super) fn carry_memory(&mut self, gods: &mut Gods, gone: u16, deed: u32) -> String {
        let name = self.civ(gone).name.clone();
        let flock = gods.gods[PLAYER].civ;
        gods.carried.push(gone);
        for region in 1..self.owner.len() {
            let town = self.settlements.iter().any(|s| {
                usize::from(s.region) == region
                    && s.ended.is_none()
                    && s.holders.iter().any(|h| h.civ == gone)
            });
            if town {
                for r in self.near(region as u16, 1) {
                    let belief = &mut gods.gods[PLAYER].belief[r as usize];
                    *belief = (*belief + 0.3).min(1.0);
                }
            }
        }
        gods.nudge(soul::MERCY, 0.15);
        gods.nudge(soul::PRIDE, -0.10);
        if flock != 0 {
            gods.boons.push(Boon {
                god: PLAYER,
                deed,
                name: "A carried memory",
                civ: flock,
                region: 0,
                until: self.year + 120,
                push: Push {
                    stability: 0.03,
                    learning: 0.04,
                    wars: -0.15,
                    ..N
                },
            });
        }
        let kept: Vec<u32> = self
            .civ(gone)
            .notable
            .iter()
            .rev()
            .take(3)
            .map(|n| n.1)
            .collect();
        for event in kept {
            gods.echo(deed, self.year, event, String::new());
        }
        format!(
            "You lived the last day of {name}, from every window. Their songs are in your people's mouths now."
        )
    }

    /// Once a year, after the gods have moved.
    pub(super) fn tend_legacy(&mut self, gods: &mut Gods) {
        self.follow_apostle(gods);
        self.pass_relics(gods);
        self.watch_usurper(gods);
        self.find_lawbreaker(gods);
        self.run_trial(gods);
        // The image grows with every sermon, until it no longer looks like the god.
        let fervor = gods.gods[PLAYER].fervor;
        gods.image = (gods.image + 0.0011 * fervor - 0.0002).clamp(0.0, 1.0);
    }

    fn follow_apostle(&mut self, gods: &mut Gods) {
        let Some(apostle) = gods.apostle.clone() else {
            return;
        };
        if self.year < apostle.dies {
            return;
        }
        gods.apostle = None;
        if !self.is_alive(apostle.civ) {
            return;
        }
        gods.gods[PLAYER].fervor = (gods.gods[PLAYER].fervor + 0.10).min(1.0);
        let (people, home, name) = (
            self.civ(apostle.civ).name.clone(),
            self.civ(apostle.civ).home,
            apostle.name,
        );
        let age = self.year - apostle.born;
        let text = match apostle.manner {
            1 | 4 => format!(
                "*{name}* of *{people}* died at {age}. Last words: \"Tell the god I was right.\""
            ),
            3 => format!(
                "*{name}* of *{people}* died at {age}, still not sure who had been speaking."
            ),
            _ => format!(
                "*{name}* of *{people}*, who heard the god, died at {age}. The whole town walked along."
            ),
        };
        self.log(event::RELIGION, &[apostle.civ], home, false, text);
    }

    fn pass_relics(&mut self, gods: &mut Gods) {
        let mut relics = std::mem::take(&mut gods.relics);
        for relic in &mut relics {
            relic.weight = (relic.weight + 0.0009).min(1.0);
            let now = self.folk_at(relic.region as usize);
            if now == relic.civ || now == 0 {
                continue;
            }
            let (old, new) = (self.civ(relic.civ).name.clone(), self.civ(now).name.clone());
            let took = self.is_alive(relic.civ);
            relic.civ = now;
            relic.weight = (relic.weight + 0.10).min(1.0);
            let name = relic.name.clone();
            let line = if took {
                format!("Taken from {old} by {new}.")
            } else {
                format!("Inherited by {new} when {old} fell.")
            };
            relic.past.push((self.year, line));
            if relic.past.len() > 16 {
                relic.past.remove(1);
            }
            if relic.weight > 0.3 {
                let text = format!(
                    "The *{name}* passed from *{old}* to *{new}*, and both wrote a song about it."
                );
                let event = self.log(
                    event::CULTURE,
                    &[now],
                    relic.region,
                    relic.weight > 0.6,
                    text.clone(),
                );
                gods.echo(relic.deed, self.year, event, text);
            }
        }
        gods.relics = relics;
    }

    /// Too many miracles and one clever ruler: the god's own words are used against it.
    fn watch_usurper(&mut self, gods: &mut Gods) {
        let flock = gods.gods[PLAYER].civ;
        if let Some(mut usurper) = gods.usurper.take() {
            usurper.power -= 0.005;
            let over = usurper.power <= 0.0 || !self.is_alive(usurper.civ);
            if !over {
                gods.usurper = Some(usurper);
                return;
            }
            gods.last_usurper = self.year;
            gods.nudge(soul::CURIOSITY, 0.15);
            if self.is_alive(usurper.civ) {
                let (people, home, name) = (
                    self.civ(usurper.civ).name.clone(),
                    self.civ(usurper.civ).home,
                    usurper.name,
                );
                let years = self.year - usurper.since;
                let text = format!(
                    "After {years} years the tower of *{name}* fell silent. *{people}* woke up."
                );
                self.log(event::RELIGION, &[usurper.civ], home, true, text);
            }
            return;
        }
        if flock == 0
            || self.civ(flock).stage < stage::KINGDOM
            || self.year - gods.last_usurper < 400
        {
            return;
        }
        let god = &gods.gods[PLAYER];
        let odds = 0.010 * (god.spoiled - 0.30).max(0.0)
            + 0.004 * (gods.image - 0.45).max(0.0) * god.fervor;
        if !gods.dice.chance(odds) {
            return;
        }
        let name = gods.namer.person(self.civ(flock).culture);
        let (people, home) = (self.civ(flock).name.clone(), self.civ(flock).home);
        let text = format!(
            "*{name}* of *{people}* learned to speak in the god's voice, and people knelt."
        );
        self.log(event::RELIGION, &[flock], home, true, text);
        gods.usurper = Some(Usurper {
            name,
            since: self.year,
            civ: flock,
            power: 1.0,
        });
    }

    /// Acts that go around the one who claims to speak for the god.
    pub(super) fn shake_usurper(&self, gods: &mut Gods, kind: u8) -> &'static str {
        let blow = match kind {
            act::SIGN | act::CLEAR | act::APOSTLE => 0.30,
            act::CHOSEN | act::LIVE => 0.40,
            act::SPEAK => 1.0,
            act::DREAM | act::NIGHTMARE => 0.15,
            _ => return "",
        };
        let Some(usurper) = gods.usurper.as_mut() else {
            return "";
        };
        usurper.power -= blow;
        if usurper.power <= 0.0 {
            " The false voice broke."
        } else {
            " The false voice trembled."
        }
    }

    /// A strict law, kept for long, and someone who breaks it because it was right to.
    fn find_lawbreaker(&mut self, gods: &mut Gods) {
        let flock = gods.gods[PLAYER].civ;
        if flock == 0 || self.year - gods.last_trial_case < 250 {
            return;
        }
        let case = gods
            .laws
            .iter()
            .find(|l| l.ended.is_none() && l.kept_by(flock) > 0.55 && self.year - l.year > 120)
            .map(|l| (l.id, l.text()));
        let Some((law, words)) = case else { return };
        if !gods.dice.chance(0.02) {
            return;
        }
        gods.last_trial_case = self.year;
        let name = gods.namer.person(self.civ(flock).culture);
        let (people, home) = (self.civ(flock).name.clone(), self.civ(flock).home);
        let why = *gods.dice.pick(&[
            "to save a stranger",
            "for a sick child",
            "to free a friend",
            "to bury an enemy",
            "to warn a neighbor",
        ]);
        let text = format!(
            "*{name}* of *{people}* broke the god's law {why}, and stood before the elders."
        );
        self.log(event::RELIGION, &[flock], home, true, text);
        for (kind, text) in [
            (
                offer::PARDON,
                format!(
                    "{name} broke \"{words}\" {why}. Pardon them: a law may be broken for love."
                ),
            ),
            (
                offer::PUNISH,
                format!("{name} broke \"{words}\" {why}. Let them be judged: a law is a law."),
            ),
        ] {
            gods.offers.push(others::Offer {
                id: gods.next_offer,
                god: PLAYER,
                kind,
                text,
                cost: 0.0,
                until: self.year + 60,
                taken: false,
                a: flock,
                b: law as u16,
                done: false,
            });
            gods.next_offer += 1;
        }
    }

    pub(super) fn judge(&mut self, gods: &mut Gods, pardon: bool, civ: u16, law: u16) -> String {
        gods.offers
            .retain(|o| !matches!(o.kind, offer::PARDON | offer::PUNISH));
        if let Some(law) = gods.laws.iter_mut().find(|l| l.id == u32::from(law)) {
            for keeper in &mut law.keepers {
                keeper.1 = (keeper.1 + if pardon { -0.10 } else { 0.12 }).clamp(0.05, 1.0);
            }
        }
        if self.is_alive(civ) {
            let push = if pardon {
                Push {
                    learning: 0.10,
                    stability: 0.02,
                    ..N
                }
            } else {
                Push {
                    stability: 0.06,
                    learning: -0.06,
                    ..N
                }
            };
            let name = if pardon {
                "The pardoned one"
            } else {
                "The strict years"
            };
            gods.boons.push(Boon {
                god: PLAYER,
                deed: 0,
                name,
                civ,
                region: 0,
                until: self.year + 60,
                push,
            });
        }
        let way = if pardon { 1.0 } else { -1.0 };
        gods.nudge(soul::MERCY, 0.15 * way);
        gods.nudge(soul::CURIOSITY, 0.12 * way);
        if pardon {
            "They walked home free. For the first time, someone had said no to you, and you agreed."
                .to_owned()
        } else {
            "Nobody spoke on the way home. The law has never been kept so well.".to_owned()
        }
    }

    /// In games with a great trial, every people turns on every other at the appointed time.
    fn run_trial(&mut self, gods: &mut Gods) {
        let Some(trial) = gods.trial else { return };
        let flock = gods.gods[PLAYER].civ;
        let left = trial - self.year;
        if matches!(left, 500 | 100) && flock != 0 {
            let home = self.civ(flock).home;
            let text = format!(
                "Old stones name a year of trial for all peoples. It is {left} years away."
            );
            self.log(event::RELIGION, &[flock], home, true, text);
        }
        if left == 0 {
            let event = self.log(
                event::WAR,
                &[],
                0,
                true,
                "The year of trial came, and the gods sent their peoples against each other."
                    .to_owned(),
            );
            self.mark_epoch(event);
        }
        if left == -TRIAL_YEARS {
            let event = self.log(
                event::DIPLOMACY,
                &[],
                0,
                true,
                "The trial ended. Those who were left looked at each other, and began to count."
                    .to_owned(),
            );
            self.mark_epoch(event);
        }
    }

    pub(super) fn in_trial(&self, gods: &Gods) -> bool {
        gods.trial
            .is_some_and(|start| (start..start + TRIAL_YEARS).contains(&self.year))
    }

    /// What the trial and the relics do to every people.
    pub(super) fn legacy_pushes(&self, gods: &Gods, pushes: &mut [Push]) {
        if self.in_trial(gods) {
            for god in &gods.gods {
                // Peoples whose gods swore peace stay out of it.
                if god.civ != 0 && god.ended.is_none() && god.pact <= self.year {
                    pushes[god.civ as usize].add(
                        Push {
                            wars: 1.4,
                            temper: 0.25,
                            arms: 0.08,
                            ..N
                        },
                        1.0,
                    );
                }
            }
        }
        for relic in &gods.relics {
            if relic.civ != 0 {
                pushes[relic.civ as usize].add(
                    Push {
                        stability: 0.05,
                        arms: 0.04,
                        learning: 0.03,
                        ..N
                    },
                    relic.weight,
                );
            }
        }
        if let Some(usurper) = &gods.usurper {
            // Order, and a people that has stopped asking.
            pushes[usurper.civ as usize].add(
                Push {
                    stability: 0.07,
                    learning: -0.28,
                    wealth: -0.05,
                    ..N
                },
                usurper.power,
            );
        }
    }

    /// Peoples that ended lately and whose memory nobody carries yet.
    pub(super) fn the_gone(&self, gods: &Gods) -> Vec<u16> {
        let mut gone: Vec<u16> = (1..self.civs.len() as u16)
            .filter(|&id| {
                let civ = self.civ(id);
                civ.stage > stage::TRIBE
                    && civ.ended.is_some_and(|y| self.year - y < 250)
                    && !gods.carried.contains(&id)
            })
            .collect();
        gone.reverse();
        gone.truncate(6);
        gone
    }

    /// What the apostle says about an act, in their own manner.
    pub(super) fn apostle_says(&self, gods: &mut Gods, kind: &acts::ActKind, took: bool) -> String {
        let Some(apostle) = gods.apostle.clone() else {
            return String::new();
        };
        if !gods.dice.chance(0.45) {
            return String::new();
        }
        let name = apostle.name;
        let cruel = kind.group == "Wrath" && kind.id != act::MERCY;
        let words = match (apostle.manner, cruel, took) {
            (0, true, _) => "I will wait until you are less angry.",
            (0, _, _) => "It will take a generation. We have one.",
            (1, true, _) => "There were children there.",
            (1, _, false) => "That did not work. I told you.",
            (1, _, true) => "Good. Now leave them alone for a while.",
            (2, true, _) => "I have no joke for this one.",
            (2, _, _) => "My aunt says thank you. She says it to everyone.",
            (3, _, true) => "Was that you, or the weather?",
            (3, _, false) => "So there are things you cannot do.",
            (4, true, _) => "They will remember, and so will I.",
            (4, _, _) => "Do not make them soft.",
            (_, true, _) => "Please. Once was enough.",
            _ => "They are sleeping better. I checked.",
        };
        format!(" {name}: \"{words}\"")
    }

    /// When people reach for the stars, every realm votes on whether gods should stay.
    pub(super) fn hold_vote(&self, gods: &Gods) -> (u32, u32, Vec<(u16, bool)>) {
        let god = &gods.gods[PLAYER];
        let record = (f64::from(god.kind) - 1.5 * f64::from(god.cruel))
            / (4.0 + f64::from(god.kind + god.cruel));
        let mut votes = Vec::new();
        for id in self.realms() {
            let belief = self.belief_in(god, id);
            let laws = gods
                .laws
                .iter()
                .filter(|l| l.ended.is_none() && l.kept_by(id) > 0.3)
                .count() as f64;
            votes.push((id, 0.9 * belief + 0.35 * record + 0.05 * laws > 0.37));
        }
        let yes = votes.iter().filter(|v| v.1).count() as u32;
        (yes, votes.len() as u32 - yes, votes)
    }
}
