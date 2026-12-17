//! What people ask for. Most of it is small.

use serde::Serialize;

use super::{Gods, PLAYER, acts, acts::act};
use crate::{contract::stage, history::History, learning::DISCOVERIES};

#[derive(Clone, Debug, Serialize)]
pub struct Prayer {
    pub id: u32,
    pub year: i32,
    pub who: String,
    pub text: String,
    /// The act that would answer it.
    pub act: u8,
    pub target: u32,
    pub choice: u32,
    pub civ: u16,
    pub region: u16,
}

/// A prayer nobody answers is forgotten after this long.
const PATIENCE: i32 = 40;
const MOST: usize = 6;

/// Who, what, and the small kindness that comes closest.
const SMALL: [(&str, &str, u32); 18] = [
    (
        "a child",
        "My goat is gone. She is white, and her name is Cloud.",
        0,
    ),
    (
        "a shepherd",
        "Let the boy find his way down before dark.",
        0,
    ),
    (
        "a widow",
        "I am not asking for him back. Only for one night of sleep.",
        7,
    ),
    ("a soldier", "Let me miss tomorrow. Let everyone miss.", 3),
    ("a singer", "I have the whole song except the end.", 4),
    (
        "a cook at court",
        "The ruler has not smiled since the winter.",
        1,
    ),
    ("a sailor's daughter", "A letter would be enough.", 2),
    (
        "a night guard",
        "Please keep me awake. I have three children.",
        5,
    ),
    (
        "an old man",
        "I would like to talk to my brother. It has been forty years.",
        6,
    ),
    (
        "a prisoner",
        "Is there someone? You do not have to do anything.",
        7,
    ),
    (
        "a midwife",
        "Two at once, and only one lamp. Stay here a while.",
        7,
    ),
    ("a thief", "I will give it back if the dog stays quiet.", 5),
    (
        "a potter",
        "My neighbor stole my glaze. Make him admit it, or make me forget it.",
        6,
    ),
    ("a schoolgirl", "I wrote to the poet. Did it arrive?", 2),
    (
        "a baker",
        "Nothing today, thank you. The bread was good.",
        7,
    ),
    (
        "a skeptic",
        "I do not believe in you. But my son is out in the storm.",
        0,
    ),
    (
        "a minister",
        "The old fool on the throne needs a friend.",
        1,
    ),
    (
        "a recruit",
        "The man across the river looks like my cousin.",
        3,
    ),
];

impl History {
    /// Every ten years: what do they need, and what do they ask for?
    pub(super) fn listen(&mut self, gods: &mut Gods) {
        let year = self.year;
        let before = gods.prayers.len();
        gods.prayers
            .retain(|p| year - p.year < PATIENCE && (p.civ == 0 || self.is_alive(p.civ)));
        let ignored = before - gods.prayers.len();
        let god = &mut gods.gods[PLAYER];
        // Most people know that gods are busy.
        if god.fervor > 0.12 {
            god.fervor -= 0.004 * ignored as f64;
        }
        let flock = god.civ;
        if flock == 0 || god.ended.is_some() {
            return;
        }
        let (name, home) = (self.civ(flock).name.clone(), self.civ(flock).home);
        let realm = self.civ(flock).stage > stage::TRIBE;
        let land = self.lands_of(flock);
        let dry = land
            .iter()
            .filter(|&&r| self.drought[r as usize] > 0)
            .count()
            * 4
            > land.len();
        let wars = self.wars_of(flock);
        let mut asked: Vec<(String, String, u8, u32, u32)> = Vec::new();
        let own = u32::from(flock);
        if dry {
            asked.push((
                "the farmers".into(),
                "The wells are dry, and the sky does not care.".into(),
                act::HARVEST,
                own,
                0,
            ));
        }
        if self.sick(flock) {
            asked.push((
                "the healers".into(),
                "We have run out of herbs, and of healers.".into(),
                act::HEAL,
                own,
                0,
            ));
        }
        if let Some(&enemy) = wars.first() {
            let enemy_name = self.civ(enemy).name.clone();
            if self.civ(flock).weariness > 0.35 {
                asked.push((
                    "the mothers".into(),
                    format!("Bring them home from {enemy_name}. We do not need to win."),
                    act::DREAM,
                    own,
                    2,
                ));
            } else {
                asked.push((
                    "the generals".into(),
                    format!("Let {enemy_name} break first."),
                    act::COURAGE,
                    own,
                    0,
                ));
            }
        }
        if self.civ(flock).stability < 0.42 && realm {
            asked.push((
                "the council".into(),
                "Brothers do not greet each other any more.".into(),
                act::CALM,
                own,
                0,
            ));
        }
        if self.people[home as usize] < 220.0 {
            asked.push((
                "the elders".into(),
                "There are more graves than cradles.".into(),
                act::CHILDREN,
                own,
                0,
            ));
        }
        let known = self.civ(flock).knowledge;
        if let Some(next) = DISCOVERIES.iter().position(|d| d.0 > known)
            && DISCOVERIES[next].0 - known < 0.22
            && gods.dice.chance(0.35)
        {
            asked.push((
                "a tinkerer".into(),
                format!(
                    "I am so close. If I only knew how to {}.",
                    DISCOVERIES[next].1
                ),
                act::TEACH,
                own,
                next as u32,
            ));
        }
        if gods.dice.chance(0.18) && realm {
            let town = *gods.dice.pick(&self.settlements_of(flock));
            let (town_name, region) = {
                let town = &self.settlements[town as usize];
                (town.name.clone(), town.region)
            };
            let drifted = gods.dice.chance(0.5);
            if drifted {
                asked.push((
                    format!("the people of {town_name}"),
                    "Hold your hand over our roofs.".into(),
                    act::SHIELD,
                    u32::from(region),
                    0,
                ));
            } else {
                asked.push((
                    format!("a priest of {town_name}"),
                    "You spoke to my grandfather here. Was it true?".into(),
                    act::HOLY,
                    u32::from(region),
                    0,
                ));
            }
        }
        if let Some(law) = gods
            .laws
            .iter()
            .find(|l| l.ended.is_none() && l.reading != 0 && l.split.is_some())
            && gods.dice.chance(0.3)
        {
            asked.push((
                "two scholars".into(),
                format!("Settle it for us. Did you say \"{}\"?", law.text()),
                act::CLEAR,
                law.id,
                0,
            ));
        }
        // And one small thing.
        let (who, text, kindness) = *gods.dice.pick(&SMALL);
        asked.push((
            format!("{who} of {name}"),
            text.into(),
            act::KINDNESS,
            own,
            kindness,
        ));
        for (who, text, kind, target, choice) in asked {
            let known = gods
                .prayers
                .iter()
                .any(|p| p.act == kind && (kind != act::KINDNESS || p.text == text));
            if known {
                continue;
            }
            if gods.prayers.len() >= MOST {
                // The oldest small prayer makes room.
                let at = gods
                    .prayers
                    .iter()
                    .position(|p| p.act == act::KINDNESS)
                    .unwrap_or(0);
                gods.prayers.remove(at);
            }
            gods.prayers.push(Prayer {
                id: gods.next_prayer,
                year,
                who,
                text,
                act: kind,
                target,
                choice,
                civ: flock,
                region: home,
            });
            gods.next_prayer += 1;
        }
    }

    pub(super) fn answer(&mut self, gods: &mut Gods, id: u32, odds: f64) -> acts::Outcome {
        let Some(at) = gods.prayers.iter().position(|p| p.id == id) else {
            return acts::Outcome::default();
        };
        let prayer = gods.prayers.remove(at);
        let took = gods.dice.chance(odds);
        let kind = acts::kind_of(prayer.act).expect("prayers ask for real acts");
        let last = gods.last_kindness;
        let mut outcome = self.carry_out(gods, PLAYER, kind, prayer.target, prayer.choice, took);
        // Answering does not use up the free kindness.
        gods.last_kindness = last;
        let god = &mut gods.gods[PLAYER];
        god.fervor = (god.fervor + if took { 0.07 } else { -0.05 }).clamp(0.0, 1.0);
        if !took {
            outcome
                .text
                .push_str(" They had asked for it, and they noticed.");
        }
        outcome
    }
}
