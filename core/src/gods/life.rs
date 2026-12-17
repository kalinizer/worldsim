//! The people a god gets to know: chosen children, one ordinary family, small
//! kindnesses, and the god's own short life among them.

use serde::Serialize;

use super::{Boon, Gods, PLAYER, Push, acts, soul};
use crate::{
    contract::{event, land_state, person_kind},
    history::History,
};

const N: Push = Push::NONE;

#[derive(Clone, Debug, Serialize)]
pub struct Child {
    pub deed: u32,
    pub born: i32,
    pub civ: u16,
    pub name: String,
    /// Year their fate shows.
    pub due: i32,
    /// What became of them, or empty.
    pub fate: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Generation {
    pub name: String,
    pub trade: String,
    pub born: i32,
    pub note: String,
    pub place: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Family {
    pub house: String,
    /// Names stay in the family, whoever rules the land.
    pub culture: u8,
    pub region: u16,
    pub civ: u16,
    /// 0 for beggars to 4 for nobles.
    pub rank: u8,
    pub next: i32,
    pub line: Vec<Generation>,
    pub ended: Option<i32>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Life {
    pub deed: u32,
    pub name: String,
    pub body: u8,
    pub born: i32,
    pub dies: i32,
    pub region: u16,
    pub civ: u16,
    pub goodness: i32,
    pub notes: Vec<(i32, String)>,
}

/// Trades by how far the world has come, from poor to rich.
const TRADES: [[&str; 5]; 4] = [
    ["goatherd", "fisher", "potter", "healer", "elder"],
    ["day laborer", "weaver", "smith", "merchant", "magistrate"],
    ["mill hand", "carpenter", "printer", "shipowner", "judge"],
    ["night cleaner", "nurse", "engineer", "surgeon", "minister"],
];

const KEEPSAKE: [&str; 6] = [
    "a copper ring",
    "a clay whistle",
    "a blue bead",
    "a small knife",
    "a recipe for fish soup",
    "a wooden goat",
];

impl History {
    // ---- Chosen children ----

    pub(super) fn choose_child(&mut self, gods: &mut Gods, deed: u32, civ: u16) {
        let name = gods.namer.person(self.civ(civ).culture);
        let due = self.year + gods.dice.between(17, 33);
        gods.children.push(Child {
            deed,
            born: self.year,
            civ,
            name,
            due,
            fate: String::new(),
        });
    }

    pub(super) fn raise_children(&mut self, gods: &mut Gods) {
        for index in 0..gods.children.len() {
            if gods.children[index].due == self.year && gods.children[index].fate.is_empty() {
                let fate = self.grow_up(gods, index);
                gods.children[index].fate = fate;
            }
        }
    }

    fn grow_up(&mut self, gods: &mut Gods, index: usize) -> String {
        let Child {
            deed,
            civ,
            name,
            born,
            ..
        } = gods.children[index].clone();
        let civ = if self.is_alive(civ) {
            civ
        } else {
            gods.gods[PLAYER].civ
        };
        if civ == 0 {
            return format!("{name} grew up in a land without a name, and was never heard of.");
        }
        let people = self.civ(civ).name.clone();
        let home = self.civ(civ).home;
        let age = self.year - born;
        let tribe = self.civ(civ).stage == 0;
        let roll = gods.dice.fraction();
        let (fate, news, major) = if roll < 0.10 {
            gods.nudge(soul::PATIENCE, 0.05);
            (
                format!("{name} became a baker, and was happy all their life."),
                String::new(),
                false,
            )
        } else if roll < 0.20 {
            gods.gods[PLAYER].fervor = (gods.gods[PLAYER].fervor + 0.15).min(1.0);
            (
                format!(
                    "{name} died at {}, and people still leave flowers at the well.",
                    age.min(12)
                ),
                format!("A cult formed in *{people}* around *{name}*, a child who died young."),
                false,
            )
        } else if roll < 0.28 {
            let other = self.prey_of(civ).filter(|_| !tribe);
            match other {
                Some(other) => {
                    let enemy = self.civ(other).name.clone();
                    let child = self.someone(
                        gods,
                        other,
                        &name,
                        age,
                        person_kind::CONQUEROR,
                        "who was born under a foreign star",
                    );
                    gods.boons.push(Boon {
                        god: PLAYER,
                        deed,
                        name: "The lost child",
                        civ: other,
                        region: 0,
                        until: self.year + 25,
                        push: Push { arms: 0.12, ..N },
                    });
                    debug_assert!(child > 0);
                    (
                        format!(
                            "{name} was carried off as a baby and became a great general, of {enemy}."
                        ),
                        format!("*{name}*, born in *{people}*, led the armies of *{enemy}*."),
                        true,
                    )
                }
                None => (
                    format!("{name} walked over the hills one day and did not come back."),
                    String::new(),
                    false,
                ),
            }
        } else if roll < 0.36 {
            let god = &mut gods.gods[PLAYER];
            god.fervor = (god.fervor - 0.18).max(0.0);
            gods.nudge(soul::CURIOSITY, 0.12);
            self.someone(
                gods,
                civ,
                &name,
                age,
                person_kind::THINKER,
                "who taught that the gods are only weather",
            );
            (
                format!("{name} became a philosopher and proved that you do not exist."),
                format!("*{name}* of *{people}* taught that the gods are only weather."),
                true,
            )
        } else {
            let (kind, note, boon_name, push, what) = match gods.dice.below(6) {
                0 => (
                    person_kind::INVENTOR,
                    "who built what nobody had asked for",
                    "The inventor's age",
                    Push {
                        learning: 0.14,
                        wealth: 0.06,
                        ..N
                    },
                    "invented half of what the next century used",
                ),
                1 => (
                    person_kind::THINKER,
                    "who answered questions with better questions",
                    "The teacher's age",
                    Push {
                        learning: 0.12,
                        stability: 0.03,
                        ..N
                    },
                    "founded a school that outlived its walls",
                ),
                2 => (
                    person_kind::ARTIST,
                    "who carved the face of a god",
                    "The singer's age",
                    Push {
                        stability: 0.06,
                        wealth: 0.05,
                        ..N
                    },
                    "made a song that everyone knew within a year",
                ),
                3 => (
                    person_kind::CONQUEROR,
                    "who won battles and hated them",
                    "The general's age",
                    Push { arms: 0.16, ..N },
                    "never lost a battle, and never wanted one",
                ),
                4 => (
                    person_kind::EXPLORER,
                    "who came back with a map and no shoes",
                    "The wanderer's age",
                    Push {
                        wealth: 0.12,
                        learning: 0.04,
                        ..N
                    },
                    "walked further than anyone had drawn",
                ),
                _ => (
                    person_kind::PROPHET,
                    "who settled a feud of ninety years",
                    "The peacemaker's age",
                    Push {
                        stability: 0.12,
                        wars: -0.4,
                        ..N
                    },
                    "ended a feud that nobody alive had begun",
                ),
            };
            self.someone(gods, civ, &name, age, kind, note);
            gods.boons.push(Boon {
                god: PLAYER,
                deed,
                name: boon_name,
                civ,
                region: 0,
                until: self.year + 40,
                push,
            });
            gods.gods[PLAYER].fervor = (gods.gods[PLAYER].fervor + 0.10).min(1.0);
            (
                format!("{name} {what}."),
                format!("*{name}* of *{people}* {what}."),
                true,
            )
        };
        let event = if news.is_empty() {
            0
        } else {
            self.log(event::CULTURE, &[civ], home, major, news)
        };
        gods.echo(deed, self.year, event, fate.clone());
        fate
    }

    /// Adds a person with a name that was chosen already.
    fn someone(
        &mut self,
        gods: &mut Gods,
        civ: u16,
        name: &str,
        age: i32,
        kind: u8,
        note: &str,
    ) -> u32 {
        let house = gods.namer.house(self.civ(civ).culture);
        let id = self.add_named_person(kind, civ, name, &house, age);
        self.person_mut(id).note = note.to_owned();
        id
    }

    // ---- Small kindnesses ----

    pub(super) fn be_kind(&mut self, gods: &mut Gods, deed: u32, choice: u32, civ: u16) -> String {
        gods.last_kindness = self.year;
        gods.nudge(soul::MERCY, 0.03);
        let people = self.civ(civ).name.clone();
        let name = gods.namer.person(self.civ(civ).culture);
        let text = match choice {
            0 => format!(
                "{name}, six years old, found the way home to {people} by following a white moth."
            ),
            1 => format!(
                "A dog without an owner moved into the palace of {people}. The ruler laughed again."
            ),
            2 => format!("The letter to {name} arrived after eleven years. The answer was yes."),
            3 => {
                format!("A soldier of {people} missed {name} by a hand's width, on purpose or not.")
            }
            4 => format!("{name} of {people} found the last line of the song in a puddle."),
            5 => format!(
                "{name}, on night watch in {people}, woke up just before the fire reached the hay."
            ),
            6 => format!("{name} and an old enemy in {people} shared a bench, then bread."),
            _ => format!("{name} of {people} was not alone that night."),
        };
        gods.kindnesses.push((self.year, text.clone()));
        // One in four matters later, and nobody will know why.
        if gods.dice.chance(0.26) {
            let due = self.year + gods.dice.between(15, 45);
            gods.children.push(Child {
                deed,
                born: self.year - 6,
                civ,
                name,
                due,
                fate: String::new(),
            });
        }
        text
    }

    // ---- One family ----

    pub(super) fn begin_family(&mut self, gods: &mut Gods, civ: u16) -> String {
        let culture = self.civ(civ).culture;
        let house = gods.namer.house(culture);
        let keepsake = *gods.dice.pick(&KEEPSAKE);
        let region = self.civ(civ).home;
        let rank = gods.dice.below(3) as u8;
        let mut family = Family {
            house: house.clone(),
            culture,
            region,
            civ,
            rank,
            next: self.year + gods.dice.between(22, 32),
            line: Vec::new(),
            ended: None,
        };
        let first = self.member(gods, &family, format!("owns {keepsake}"));
        let text = format!(
            "{} {house}, {} in {}, {}.",
            first.name, first.trade, first.place, first.note
        );
        family.line.push(first);
        gods.family = Some(family);
        text
    }

    fn member(&self, gods: &mut Gods, family: &Family, note: String) -> Generation {
        let table = match self.knowledge[family.region as usize] {
            k if k < 1.0 => 0,
            k if k < 3.0 => 1,
            k if k < 5.0 => 2,
            _ => 3,
        };
        Generation {
            name: gods.namer.person(family.culture),
            trade: TRADES[table][family.rank.min(4) as usize].to_owned(),
            born: self.year,
            note,
            place: self.region_name(family.region).to_owned(),
        }
    }

    /// A new generation every 25 years or so, shaped by what happened around it.
    pub(super) fn follow_family(&mut self, gods: &mut Gods) {
        let Some(mut family) = gods.family.take() else {
            return;
        };
        if family.ended.is_some() || self.year < family.next {
            gods.family = Some(family);
            return;
        }
        family.next = self.year + gods.dice.between(22, 33);
        let region = family.region as usize;
        let civ = self.folk_at(region);
        let before = family.civ;
        family.civ = civ;
        let sick = self.has_state(family.region, land_state::PLAGUE);
        let hungry = self.drought[region] > 0;
        let burned = self.ruin[region] > 0.25;
        let at_war = civ != 0 && !self.wars_of(civ).is_empty();
        let lucky = civ != 0 && self.civ(civ).golden_until > self.year;
        let mut luck = gods.dice.range(-1.0, 1.0);
        let moves = burned || hungry || (civ == 0 && before != 0) || gods.dice.chance(0.16);
        let note = if sick && gods.dice.chance(0.5) {
            luck -= 0.6;
            "lost two sisters to the plague".to_owned()
        } else if burned {
            luck -= 0.7;
            "carried the keepsake out of a burning house".to_owned()
        } else if civ != before && civ != 0 && before != 0 {
            let name = self.civ(civ).name.clone();
            format!("grew up under the flag of {name}, and hid the old one")
        } else if at_war && gods.dice.chance(0.6) {
            luck -= 0.2;
            if gods.dice.chance(0.5) {
                "came back from the war with one ear"
            } else {
                "walked away from a battle and was followed"
            }
            .to_owned()
        } else if lucky {
            luck += 0.5;
            "was painted by someone famous".to_owned()
        } else {
            let plain = [
                "married the neighbor after eleven years of arguing",
                "built a bridge that is still there",
                "taught the neighbor's children to count",
                "never left the valley and never wanted to",
                "wrote letters to the king, and once got an answer",
                "won a goat in a bet",
                "planted the big tree behind the house",
                "learned the old songs from a blind aunt",
                "sold the keepsake and bought it back",
                "had seven children and knew all their names",
                "paid off the debt of a great-grandfather",
                "found a coin with a face nobody knew",
                "kept a lamp lit for a brother at sea",
                "was the first of the family to read",
                "read everything about the family, and laughed",
                "swore never to speak of the well",
                "refused a title",
                "baked bread for both armies",
            ];
            (*gods.dice.pick(&plain)).to_owned()
        };
        if luck > 0.45 {
            family.rank = (family.rank + 1).min(4);
        } else if luck < -0.5 {
            family.rank = family.rank.saturating_sub(1);
        }
        if moves {
            let near: Vec<u16> = self.world.regions[region]
                .neighbors
                .iter()
                .copied()
                .filter(|&n| self.people[n as usize] > 20.0 && self.drought[n as usize] == 0)
                .collect();
            if !near.is_empty() {
                family.region = *gods.dice.pick(&near);
            }
        }
        // The line ends only when the land itself empties.
        if self.people[region] < 5.0 {
            family.ended = Some(self.year);
            let next = self.member(
                gods,
                &family,
                "was the last, and gave the keepsake to a stranger".to_owned(),
            );
            family.line.push(next);
        } else {
            let next = self.member(gods, &family, note);
            family.line.push(next);
        }
        gods.family = Some(family);
    }

    // ---- A mortal life ----

    pub(super) fn begin_life(&mut self, gods: &mut Gods, civ: u16, body: u32, deed: u32) -> String {
        let name = gods.namer.person(self.civ(civ).culture);
        let towns = self.settlements_of(civ);
        let region = if towns.is_empty() {
            self.civ(civ).home
        } else {
            self.settlements[*gods.dice.pick(&towns) as usize].region
        };
        let place = self.region_name(region).to_owned();
        let body = body as u8;
        let dies = self.year + gods.dice.between(38, 81);
        let what = acts::BODIES[body as usize];
        gods.life = Some(Life {
            deed,
            name: name.clone(),
            body,
            born: self.year,
            dies,
            region,
            civ,
            goodness: 0,
            notes: vec![(
                0,
                format!("You were born in {place}. You cried, like everyone."),
            )],
        });
        format!("{name} was born in {place}, and will be a {what}. You have forgotten everything.")
    }

    pub(super) fn live_among_them(&mut self, gods: &mut Gods) {
        let Some(mut life) = gods.life.take() else {
            return;
        };
        let age = self.year - life.born;
        let region = life.region as usize;
        let mut note = |text: String| life.notes.push((age, text));
        // What happens around you, as you would remember it.
        let news: Vec<String> = self
            .news_of_year()
            .into_iter()
            .filter(|(_, _, civs, _, _)| life.civ != 0 && civs.contains(&life.civ))
            .map(|(_, _, _, _, text)| acts::plain(&text))
            .collect();
        if age >= 6
            && age % 3 == 0
            && let Some(text) = news.first()
        {
            note(format!("You heard the news: {text}"));
        }
        if self.has_state(life.region, land_state::PLAGUE) && age > 2 && gods.dice.chance(0.3) {
            note(
                "The sickness came to your street. You asked the god why, and got no answer."
                    .to_owned(),
            );
            life.goodness += 1;
            if gods.dice.chance(0.2) {
                life.dies = life.dies.min(self.year);
            }
        }
        if self.drought[region] > 2 && gods.dice.chance(0.15) {
            life.notes.push((
                age,
                "There was no bread. You shared what you did not have.".to_owned(),
            ));
            life.goodness += 2;
        }
        let steps = [5, 11, 17, 24, 33, 45, 60];
        if steps.contains(&age) {
            let text = life_step(gods, life.body, age);
            life.goodness += 1;
            life.notes.push((age, text));
        }
        if self.year >= life.dies {
            self.end_life(gods, life);
        } else {
            gods.life = Some(life);
        }
    }

    fn end_life(&mut self, gods: &mut Gods, mut life: Life) {
        let age = self.year - life.born;
        let object = *gods.dice.pick(&KEEPSAKE);
        life.notes.push((
            age,
            format!("You died at {age}, and remembered everything. You left {object} behind."),
        ));
        let gain = (10.0 + 4.0 * f64::from(life.goodness)).min(45.0);
        let god = &mut gods.gods[PLAYER];
        god.favor += gain;
        god.fervor = (god.fervor + 0.12).min(1.0);
        gods.nudge(soul::MERCY, 0.08);
        gods.nudge(soul::PRIDE, -0.08);
        for (age, text) in &life.notes {
            if let Some(deed) = gods.deeds.iter_mut().find(|d| d.id == life.deed) {
                deed.echoes.push(super::Echo {
                    year: life.born + age,
                    event: 0,
                    text: text.clone(),
                });
            }
        }
        let body = acts::BODIES[life.body as usize];
        gods.lives
            .push((life.name.clone(), body, life.born, self.year));
        // Some lives start a faith of their own.
        if life.civ != 0 && self.is_alive(life.civ) && life.goodness >= 7 {
            let people = self.civ(life.civ).name.clone();
            let name = &life.name;
            let who = if self.civ(life.civ).population < 20_000.0 {
                "everyone"
            } else {
                "thousands"
            };
            let text =
                format!("*{name}*, a {body} of *{people}*, died, and {who} came to the grave.");
            let event = self.log(
                event::RELIGION,
                &[life.civ],
                life.region,
                false,
                text.clone(),
            );
            gods.echo(life.deed, self.year, event, text);
        }
    }
}

fn life_step(gods: &mut Gods, body: u8, age: i32) -> String {
    let roll = gods.dice.below(2);
    match (age, roll) {
        (5, 0) => "You asked who made the sky. Your mother told you, and got most of it wrong.",
        (5, _) => "You had a friend nobody else could see.",
        (11, 0) => "You learned to whistle, and were told to stop.",
        (11, _) => "You threw a stone at a temple and apologized to it.",
        (17, _) => match body {
            0 => "You plowed your first field alone. It was not straight.",
            1 => "You saw land disappear for the first time, and loved it.",
            2 => "You stole bread, then a purse, then a book, which you kept.",
            3 => "They taught you to bow to nobody, and to fear everybody.",
            4 => "You took the vow of silence and broke it in your sleep.",
            5 => "You were given a spear and told whom to hate.",
            6 => "You set your first broken bone. It was a goat's.",
            _ => "You started walking. You did not know from what.",
        },
        (24, 0) => "You fell in love. For a whole year you did not think of the gods at all.",
        (24, _) => "You told someone that you dream of seeing the whole world from above. They laughed kindly.",
        (33, _) => match body {
            0 => "Hail took the harvest. The neighbors brought half of theirs.",
            1 => "You were the only one who came back from the voyage. You do not talk about it.",
            2 => "You gave the money back, all of it, at night, through the window.",
            3 => "You signed a paper, and forty people lost their homes. You read it again for years.",
            4 => "You argued with a priest about what the god had meant. You lost.",
            5 => "You put down your weapon. Three others did the same.",
            6 => "You stayed in the town when the others fled.",
            _ => "A village gave you soup, and you told them a story. They built a shrine to it.",
        },
        (45, 0) => "You planted a tree that you will never sit under.",
        (45, _) => "A child asked if the gods listen. You said: sometimes, and then too much.",
        (60, 0) => "Your knees know the weather better than the temple does.",
        _ => "You sat in the sun with an old enemy, and neither of you remembered why.",
    }
    .to_owned()
}
