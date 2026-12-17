//! Commandments: they work through everyone who keeps them, outlive realms, and bend
//! a little with every generation that retells them.

use serde::Serialize;

use super::{Gods, PLAYER, Push, soul};
use crate::{contract::event, history::History};

pub struct LawKind {
    pub text: &'static str,
    pub push: Push,
    /// Trait it teaches, and which way.
    pub soul: (usize, f64),
    /// What people make of it later, and what that changes.
    pub readings: [(&'static str, Push); 3],
}

/// stability, learning, arms, wealth, food, births and will to war.
const fn p(
    stability: f64,
    learning: f64,
    arms: f64,
    wealth: f64,
    food: f64,
    births: f64,
    wars: f64,
) -> Push {
    Push {
        stability,
        temper: 0.0,
        learning,
        arms,
        governs: 0.0,
        wealth,
        food,
        births,
        wars,
    }
}

const fn law(
    text: &'static str,
    push: Push,
    soul: (usize, f64),
    readings: [(&'static str, Push); 3],
) -> LawKind {
    LawKind {
        text,
        push,
        soul,
        readings,
    }
}

/// The order is part of saved games: only add at the end.
pub const LAWS: [LawKind; 25] = [
    law(
        "Never strike first",
        p(0.04, 0.03, -0.04, 0.04, 0.0, 0.0, -0.75),
        (soul::MERCY, 1.0),
        [
            (
                "Strike second, but harder",
                p(0.02, 0.0, 0.14, 0.0, 0.0, 0.0, -0.45),
            ),
            (
                "Strike first only if the gods would understand",
                p(0.0, 0.0, 0.06, 0.0, 0.0, 0.0, -0.10),
            ),
            (
                "Never be seen to strike first",
                p(-0.02, 0.02, 0.08, 0.04, 0.0, 0.0, 0.25),
            ),
        ],
    ),
    law(
        "Welcome every stranger for three nights",
        p(0.0, 0.06, -0.02, 0.10, 0.0, 0.001, -0.15),
        (soul::OPENNESS, 1.0),
        [
            (
                "On the fourth night the stranger pays",
                p(0.0, 0.04, 0.0, 0.14, 0.0, 0.0, -0.10),
            ),
            (
                "Welcome every stranger, and count the spoons",
                p(0.01, 0.03, 0.02, 0.07, 0.0, 0.0, 0.0),
            ),
            (
                "Strangers may stay three nights in their life",
                p(0.03, -0.04, 0.03, -0.04, 0.0, 0.0, 0.05),
            ),
        ],
    ),
    law(
        "No ruler may reign longer than twenty years",
        p(0.05, 0.03, -0.02, 0.02, 0.0, 0.0, -0.05),
        (soul::PRIDE, -0.6),
        [
            (
                "No ruler may reign twenty years under one name",
                p(0.0, 0.0, 0.02, 0.0, 0.0, 0.0, 0.05),
            ),
            (
                "After twenty years the heir must ask three times",
                p(0.02, 0.01, 0.0, 0.0, 0.0, 0.0, 0.0),
            ),
            (
                "After twenty years the ruler is holy",
                p(-0.04, -0.03, 0.05, 0.0, 0.0, 0.0, 0.10),
            ),
        ],
    ),
    law(
        "Every child learns to read",
        p(0.0, 0.16, -0.02, 0.03, 0.0, -0.0005, 0.0),
        (soul::CURIOSITY, 1.0),
        [
            (
                "Every child learns to read the holy book",
                p(0.04, 0.05, 0.0, 0.0, 0.0, 0.0, 0.0),
            ),
            (
                "Every child of a good house learns to read",
                p(-0.02, 0.09, 0.0, 0.04, 0.0, 0.0, 0.0),
            ),
            (
                "Every child learns to read, and to doubt",
                p(-0.04, 0.22, 0.0, 0.03, 0.0, 0.0, -0.05),
            ),
        ],
    ),
    law(
        "Bury the dead under trees",
        p(0.04, 0.0, 0.0, 0.0, 0.05, 0.0005, 0.0),
        (soul::PATIENCE, 0.8),
        [
            (
                "Where a tree stands, no one may build",
                p(0.02, 0.0, 0.0, -0.05, 0.08, 0.0, 0.0),
            ),
            (
                "The greater the dead, the greater the forest",
                p(0.02, 0.0, 0.0, -0.06, 0.03, 0.0, 0.0),
            ),
            (
                "Whoever fells a tree disturbs a grandmother",
                p(0.04, -0.03, -0.02, -0.05, 0.07, 0.0, 0.0),
            ),
        ],
    ),
    law(
        "Never cut the last tree of a forest",
        p(0.01, 0.0, 0.0, -0.02, 0.10, 0.0, 0.0),
        (soul::PATIENCE, 1.0),
        [
            (
                "One tree must stand in every field",
                p(0.01, 0.0, 0.0, 0.0, 0.05, 0.0, 0.0),
            ),
            (
                "The last tree belongs to the crown",
                p(-0.02, 0.0, 0.03, 0.05, 0.03, 0.0, 0.0),
            ),
            (
                "Plant two for each one you take",
                p(0.02, 0.02, 0.0, 0.0, 0.13, 0.0, 0.0),
            ),
        ],
    ),
    law(
        "Share the harvest in bad years",
        p(0.07, 0.0, 0.0, -0.04, 0.03, 0.001, -0.05),
        (soul::MERCY, 1.0),
        [
            (
                "The temple keeps a tenth for bad years",
                p(0.04, 0.0, 0.0, -0.06, 0.05, 0.001, 0.0),
            ),
            (
                "Share in bad years, and name who did not",
                p(0.02, 0.0, 0.02, -0.02, 0.03, 0.0, 0.0),
            ),
            (
                "Every year is a bad year for someone",
                p(0.08, 0.02, -0.02, -0.08, 0.02, 0.002, -0.10),
            ),
        ],
    ),
    law(
        "No one owns a river",
        p(0.03, 0.0, 0.0, 0.05, 0.05, 0.0, -0.10),
        (soul::OPENNESS, 0.8),
        [
            (
                "No one owns a river, but bridges cost",
                p(0.0, 0.0, 0.0, 0.10, 0.02, 0.0, 0.0),
            ),
            (
                "The river owns those who live by it",
                p(0.03, 0.0, 0.03, 0.0, 0.05, 0.0, 0.05),
            ),
            (
                "Neither river nor rain nor air may be sold",
                p(0.05, 0.02, 0.0, -0.02, 0.05, 0.0, -0.05),
            ),
        ],
    ),
    law(
        "Speak no lie in a temple",
        p(0.05, 0.02, 0.0, 0.04, 0.0, 0.0, -0.05),
        (soul::PRIDE, -0.5),
        [
            (
                "Every contract is signed in a temple",
                p(0.03, 0.02, 0.0, 0.10, 0.0, 0.0, 0.0),
            ),
            (
                "What is not said in a temple may be a lie",
                p(-0.05, 0.0, 0.03, 0.05, 0.0, 0.0, 0.05),
            ),
            (
                "Stay silent in a temple, to be safe",
                p(0.03, -0.03, 0.0, 0.0, 0.0, 0.0, 0.0),
            ),
        ],
    ),
    law(
        "Keep every seventh day free",
        p(0.06, 0.03, 0.0, -0.05, -0.01, 0.0005, 0.0),
        (soul::PATIENCE, 0.6),
        [
            (
                "On the seventh day even slaves may sing",
                p(0.03, 0.01, 0.0, -0.02, 0.0, 0.0, 0.0),
            ),
            (
                "The seventh day belongs to the temple",
                p(0.03, -0.03, 0.0, -0.05, 0.0, 0.0, 0.0),
            ),
            (
                "Two days of seven are free",
                p(0.06, 0.05, -0.02, 0.01, 0.0, 0.0, -0.05),
            ),
        ],
    ),
    law(
        "Never forget a debt",
        p(0.02, 0.0, 0.0, 0.10, 0.0, 0.0, 0.05),
        (soul::PRIDE, 0.4),
        [
            (
                "A debt passes from parent to child",
                p(-0.05, 0.0, 0.02, 0.13, 0.0, 0.0, 0.05),
            ),
            (
                "Never forget an insult",
                p(-0.02, 0.0, 0.08, 0.0, 0.0, 0.0, 0.40),
            ),
            (
                "Every fiftieth year all debts are void",
                p(0.07, 0.0, 0.0, 0.03, 0.0, 0.0, -0.05),
            ),
        ],
    ),
    law(
        "Never cross the sea",
        p(0.05, -0.05, 0.02, -0.06, 0.02, 0.0005, -0.15),
        (soul::OPENNESS, -1.0),
        [
            (
                "What comes over the sea must be blessed first",
                p(0.03, -0.03, 0.02, 0.0, 0.0, 0.0, 0.0),
            ),
            (
                "Only outcasts may sail",
                p(0.02, 0.0, 0.0, 0.02, 0.0, 0.0, 0.0),
            ),
            (
                "The sea ends where our ships end",
                p(0.0, 0.03, 0.06, 0.10, 0.0, 0.0, 0.15),
            ),
        ],
    ),
    law(
        "Always look past the horizon",
        p(-0.01, 0.07, 0.0, 0.08, 0.0, 0.0, 0.05),
        (soul::CURIOSITY, 1.0),
        [
            (
                "What lies past the horizon is ours",
                p(-0.02, 0.03, 0.08, 0.07, 0.0, 0.0, 0.35),
            ),
            (
                "Every family sends one child to sea",
                p(0.0, 0.06, 0.02, 0.11, 0.0, -0.0005, 0.0),
            ),
            (
                "The horizon is also up",
                p(0.0, 0.14, 0.0, 0.03, 0.0, 0.0, 0.0),
            ),
        ],
    ),
    law(
        "Honor the old above the strong",
        p(0.08, -0.03, -0.03, 0.0, 0.0, 0.0, -0.15),
        (soul::PATIENCE, 1.0),
        [
            (
                "Only the old may speak in council",
                p(0.06, -0.09, -0.02, 0.0, 0.0, 0.0, -0.20),
            ),
            (
                "Honor the old ways above the new",
                p(0.06, -0.12, 0.0, 0.0, 0.0, 0.0, 0.0),
            ),
            (
                "Ask the old, then decide for yourself",
                p(0.04, 0.05, 0.0, 0.0, 0.0, 0.0, -0.10),
            ),
        ],
    ),
    law(
        "Let women and men rule in turn",
        p(0.05, 0.06, 0.0, 0.03, 0.0, 0.0, -0.10),
        (soul::OPENNESS, 0.8),
        [
            (
                "Two crowns, one throne",
                p(-0.02, 0.04, 0.02, 0.03, 0.0, 0.0, 0.0),
            ),
            (
                "The one who does not rule holds the purse",
                p(0.04, 0.02, 0.0, 0.09, 0.0, 0.0, -0.05),
            ),
            (
                "Let anyone rule who is fit for it",
                p(0.04, 0.10, 0.02, 0.04, 0.0, 0.0, -0.05),
            ),
        ],
    ),
    law(
        "Burn no book, even a wicked one",
        p(-0.01, 0.15, 0.0, 0.0, 0.0, 0.0, 0.0),
        (soul::CURIOSITY, 0.9),
        [
            (
                "Wicked books are kept behind three locks",
                p(0.02, 0.08, 0.0, 0.0, 0.0, 0.0, 0.0),
            ),
            (
                "Copy every book that enters the harbor",
                p(0.0, 0.18, 0.0, 0.03, 0.0, 0.0, 0.0),
            ),
            (
                "Write in the margin why it is wicked",
                p(0.01, 0.13, 0.0, 0.0, 0.0, 0.0, 0.0),
            ),
        ],
    ),
    law(
        "Take no slaves",
        p(0.06, 0.04, -0.03, -0.05, 0.0, 0.0005, -0.15),
        (soul::MERCY, 1.0),
        [
            (
                "Whoever sets foot here is free",
                p(0.05, 0.06, 0.0, 0.0, 0.0, 0.002, -0.10),
            ),
            (
                "Take no slaves of our own faith",
                p(-0.02, 0.0, 0.02, 0.04, 0.0, 0.0, 0.10),
            ),
            (
                "Servants, we call them now",
                p(-0.04, 0.0, 0.0, 0.05, 0.0, 0.0, 0.05),
            ),
        ],
    ),
    law(
        "Every town must have a garden",
        p(0.04, 0.02, 0.0, -0.01, 0.06, 0.0005, 0.0),
        (soul::PATIENCE, 0.5),
        [
            (
                "The garden must be larger than the palace",
                p(0.04, 0.01, 0.0, -0.03, 0.08, 0.0, 0.0),
            ),
            (
                "Every garden needs a gate and a fee",
                p(0.0, 0.0, 0.0, 0.05, 0.03, 0.0, 0.0),
            ),
            (
                "Every plant in the garden must be known by name",
                p(0.02, 0.10, 0.0, 0.0, 0.05, 0.001, 0.0),
            ),
        ],
    ),
    law(
        "The sword is drawn only in spring",
        p(0.03, 0.0, -0.06, 0.02, 0.0, 0.0, -0.40),
        (soul::MERCY, 0.6),
        [
            (
                "Spring is for war",
                p(0.0, 0.0, 0.08, -0.02, -0.01, 0.0, 0.35),
            ),
            (
                "The sword is drawn only for spring games",
                p(0.04, 0.0, 0.03, 0.02, 0.0, 0.0, -0.45),
            ),
            (
                "Whoever draws in winter stands alone",
                p(0.02, 0.0, 0.02, 0.0, 0.0, 0.0, -0.25),
            ),
        ],
    ),
    law(
        "Do not count the people",
        p(0.04, -0.04, -0.03, -0.04, 0.0, 0.001, 0.0),
        (soul::PRIDE, -0.6),
        [
            (
                "Count the hearths instead",
                p(0.02, 0.0, 0.0, 0.03, 0.0, 0.0, 0.0),
            ),
            (
                "No one is a number",
                p(0.07, 0.02, -0.02, -0.03, 0.0, 0.001, -0.10),
            ),
            (
                "Only the king may know the count",
                p(-0.02, 0.0, 0.04, 0.03, 0.0, 0.0, 0.10),
            ),
        ],
    ),
    law(
        "Write everything down",
        p(0.02, 0.12, 0.0, 0.04, 0.0, 0.0, 0.0),
        (soul::CURIOSITY, 0.6),
        [
            (
                "What is not written did not happen",
                p(0.0, 0.07, 0.0, 0.06, 0.0, 0.0, 0.0),
            ),
            (
                "Write it down in triplicate",
                p(0.04, 0.03, -0.03, -0.04, 0.0, 0.0, -0.05),
            ),
            (
                "Write down what went wrong, above all",
                p(0.02, 0.19, 0.03, 0.03, 0.0, 0.0, 0.0),
            ),
        ],
    ),
    law(
        "Build nothing higher than the temple",
        p(0.05, -0.03, 0.0, 0.0, 0.0, 0.0, -0.05),
        (soul::PRIDE, -0.8),
        [
            (
                "Then build the temple higher",
                p(0.02, 0.06, 0.0, -0.05, 0.0, 0.0, 0.0),
            ),
            (
                "Towers are temples if they hold a bell",
                p(0.02, 0.03, 0.02, 0.02, 0.0, 0.0, 0.0),
            ),
            ("Dig instead", p(0.0, 0.02, 0.03, 0.06, 0.0, 0.0, 0.0)),
        ],
    ),
    law(
        "Give back what you find in the ground",
        p(0.02, 0.04, 0.0, -0.06, 0.04, 0.0, 0.0),
        (soul::PRIDE, -0.5),
        [
            (
                "Finders ask the dead before they dig",
                p(0.03, 0.06, 0.0, -0.03, 0.02, 0.0, 0.0),
            ),
            (
                "Give back a tenth of what you find",
                p(0.01, 0.0, 0.0, 0.05, 0.01, 0.0, 0.0),
            ),
            (
                "What lies in the ground belongs to the unborn",
                p(0.04, 0.05, 0.0, -0.05, 0.07, 0.0, 0.0),
            ),
        ],
    ),
    law(
        "Forgive on the day of the first snow",
        p(0.06, 0.0, -0.02, 0.02, 0.0, 0.0, -0.35),
        (soul::MERCY, 1.0),
        [
            (
                "Settle every score before the first snow",
                p(-0.02, 0.0, 0.05, 0.0, 0.0, 0.0, 0.15),
            ),
            (
                "On the first snow, everyone eats at one table",
                p(0.09, 0.0, 0.0, 0.0, 0.0, 0.0005, -0.25),
            ),
            (
                "Where no snow falls, forgive when asked",
                p(0.05, 0.0, 0.0, 0.03, 0.0, 0.0, -0.30),
            ),
        ],
    ),
    law(
        "Obey no commandment without asking why",
        p(-0.04, 0.20, 0.0, 0.03, 0.0, 0.0, -0.05),
        (soul::CURIOSITY, 1.0),
        [
            ("Ask why, then obey", p(0.03, 0.08, 0.0, 0.0, 0.0, 0.0, 0.0)),
            ("Why?", p(-0.07, 0.26, -0.02, 0.0, 0.0, 0.0, 0.0)),
            ("Obey no one", p(-0.12, 0.10, -0.05, 0.04, 0.0, 0.0, -0.10)),
        ],
    ),
];

#[derive(Clone, Debug, Serialize)]
pub struct Law {
    pub id: u32,
    pub deed: u32,
    pub kind: u8,
    pub year: i32,
    /// 0 is the first wording, 1 to 3 a reading from the table.
    pub reading: u8,
    /// Every wording it has had: the year and the reading.
    pub past: Vec<(i32, u8)>,
    /// Who keeps it, and how strictly, 0 to 1.
    pub keepers: Vec<(u16, f64)>,
    pub next: i32,
    /// Year of the great quarrel over its meaning, or 0.
    pub split: Option<i32>,
    pub ended: Option<i32>,
}

impl Law {
    pub fn text(&self) -> &'static str {
        Law::wording(self.kind, self.reading)
    }

    pub fn wording(kind: u8, reading: u8) -> &'static str {
        let kind = &LAWS[kind as usize];
        match reading {
            0 => kind.text,
            n => kind.readings[n as usize - 1].0,
        }
    }

    pub fn push(&self) -> Push {
        let kind = &LAWS[self.kind as usize];
        match self.reading {
            0 => kind.push,
            n => kind.readings[n as usize - 1].1,
        }
    }

    pub fn kept_by(&self, civ: u16) -> f64 {
        self.keepers
            .iter()
            .find(|k| k.0 == civ)
            .map_or(0.0, |k| k.1)
    }

    fn set(&mut self, civ: u16, kept: f64) {
        match self.keepers.iter_mut().find(|k| k.0 == civ) {
            Some(keeper) => keeper.1 = kept,
            None => self.keepers.push((civ, kept)),
        }
    }
}

/// A short form for the log.
fn short(text: &str) -> String {
    let mut text = text.to_owned();
    if text.chars().count() > 52 {
        text = text
            .chars()
            .take(50)
            .collect::<String>()
            .trim_end()
            .to_owned()
            + "…";
    }
    text
}

impl History {
    /// Once a year: laws pass to heirs and friends, fade, and change their meaning.
    pub(super) fn keep_laws(&mut self, gods: &mut Gods) {
        let mut laws = std::mem::take(&mut gods.laws);
        for law in &mut laws {
            if law.ended.is_none() {
                self.hand_down(gods, law);
                self.bend_law(gods, law);
            }
        }
        gods.laws = laws;
    }

    fn hand_down(&mut self, gods: &mut Gods, law: &mut Law) {
        let year = self.year;
        // The heirs of a fallen realm keep what their parents kept.
        let fallen: Vec<(u16, f64)> = law
            .keepers
            .iter()
            .copied()
            .filter(|k| !self.is_alive(k.0))
            .collect();
        law.keepers.retain(|k| self.is_alive(k.0));
        for &(old, kept) in &fallen {
            for id in self.alive.clone() {
                let civ = self.civ(id);
                let kin = civ.founded == year && civ.folk == self.civ(old).folk;
                if kin && law.kept_by(id) < 0.8 * kept {
                    law.set(id, 0.85 * kept);
                }
            }
        }
        let flock = gods.gods[PLAYER].civ;
        if !fallen.is_empty() && flock != 0 && law.kept_by(flock) == 0.0 {
            law.set(flock, 0.4);
        }
        for index in 0..law.keepers.len() {
            let (civ, kept) = law.keepers[index];
            let belief = self.belief_in(&gods.gods[PLAYER], civ);
            let fit = gods.soul[LAWS[law.kind as usize].soul.0] * LAWS[law.kind as usize].soul.1;
            let fit = if civ == flock { fit } else { 0.0 };
            // An old law holds even where nobody prays any more.
            let habit = (f64::from(year - law.year) / 1_500.0).min(0.25);
            let aim = (0.25 + 0.6 * belief + 0.2 * fit + habit).clamp(0.0, 1.0);
            law.keepers[index].1 = kept + 0.02 * (aim - kept);
        }
        // Friends and trading partners take up a law that works.
        for index in 0..law.keepers.len() {
            let (civ, kept) = law.keepers[index];
            if kept < 0.55 || law.keepers.len() > 11 || !gods.dice.chance(0.006) {
                continue;
            }
            let friends: Vec<u16> = self
                .contacts_of(civ)
                .into_iter()
                .filter(|&n| matches!(self.status_between(civ, n), 1 | 2) && law.kept_by(n) == 0.0)
                .collect();
            if friends.is_empty() {
                continue;
            }
            let friend = *gods.dice.pick(&friends);
            law.set(friend, 0.3);
            let (a, b) = (self.civ(friend).name.clone(), self.civ(civ).name.clone());
            let text = format!("*{a}* took up a law of *{b}*: \"{}\".", short(law.text()));
            let home = self.civ(friend).home;
            let event = self.log(event::CULTURE, &[friend, civ], home, false, text.clone());
            gods.echo(law.deed, year, event, text);
        }
        if law.keepers.is_empty() {
            law.ended = Some(year);
        }
    }

    /// Every few generations someone hears the law a little differently.
    fn bend_law(&mut self, gods: &mut Gods, law: &mut Law) {
        if self.year < law.next {
            return;
        }
        law.next = self.year + gods.dice.between(45, 120);
        let Some(&(civ, kept)) = law
            .keepers
            .iter()
            .max_by(|a, b| a.1.total_cmp(&b.1).then(b.0.cmp(&a.0)))
        else {
            return;
        };
        let home = self.civ(civ).home;
        let people = self.civ(civ).name.clone();
        let tell = |history: &mut History, gods: &mut Gods, major: bool, text: String| {
            let kind = event::RELIGION;
            let event = history.log(kind, &[civ], home, major, text.clone());
            gods.echo(law.deed, history.year, event, text);
        };
        let roll = gods.dice.fraction();
        if roll < 0.34 {
            let other = (law.reading + 1 + gods.dice.below(3) as u8) % 4;
            let before = short(law.text());
            law.reading = other;
            law.past.push((self.year, other));
            let after = short(law.text());
            let text = match gods.dice.below(3) {
                0 => format!("In *{people}* they now say: \"{after}\"."),
                1 => format!("Judges of *{people}* read the old law anew: \"{after}\"."),
                _ => format!("A copyist's slip in *{people}* gave the law new words: \"{after}\"."),
            };
            let major = before != after && gods.dice.chance(0.4);
            tell(self, gods, major, text);
        } else if roll < 0.44 && law.split.is_none() && kept > 0.4 && self.year - law.year > 150 {
            law.split = Some(self.year);
            let text = format!(
                "The strict and the gentle of *{people}* quarrel over \"{}\".",
                short(law.text())
            );
            tell(self, gods, true, text);
            let stability = &mut self.civ_mut(civ).stability;
            *stability = (*stability - 0.12).max(0.0);
        } else if roll < 0.62 {
            let words = short(law.text());
            let text = match gods.dice.below(6) {
                0 => format!("A saint of *{people}* died rather than break \"{words}\"."),
                1 => format!("A court in *{people}* ruled on \"{words}\" in a case about goats."),
                2 => format!("\"{words}\" became a proverb in *{people}*."),
                3 => format!("Children of *{people}* skip rope to \"{words}\"."),
                4 => format!("An inn in *{people}* is named after \"{words}\"."),
                _ => format!("Scholars of *{people}* argue if \"{words}\" was meant as a joke."),
            };
            tell(self, gods, false, text);
        }
    }
}
