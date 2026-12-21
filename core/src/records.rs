//! Records that several systems add to: persons and sites. Also the yearly
//! comparison that finds out which records the page has not seen yet.

use serde::Serialize;

use crate::{
    contract::{self, Person, Site},
    hash::StateHasher,
    history::History,
};

/// Anything the page hears about once it changes, until it ends.
pub trait Record: Clone + PartialEq + Serialize {
    fn ended(&self) -> bool;
}

macro_rules! record {
    ($($name:ty: $end:ident),*) => {
        $(impl Record for $name {
            fn ended(&self) -> bool {
                self.$end.is_some()
            }
        })*
    };
}

record!(
    contract::Faith: ended_year,
    contract::Folk: ended_year,
    contract::Person: died_year,
    contract::Route: closed_year,
    contract::Site: ended_year,
    contract::Bloc: ended_year
);

/// The last version of each record that was sent.
pub struct Sent<T>(Vec<Option<T>>);

impl<T> Default for Sent<T> {
    fn default() -> Self {
        Sent(Vec::new())
    }
}

impl<T: Record> Sent<T> {
    /// Records that are new or changed. Slot 0 is a placeholder and is skipped.
    /// A record that was sent as ended is never sent again.
    pub fn news(&mut self, now: &[T]) -> Vec<T> {
        self.0.resize(now.len(), None);
        let mut news = Vec::new();
        for (old, record) in self.0.iter_mut().zip(now).skip(1) {
            let same = old.as_ref().is_some_and(|old| old.ended() || old == record);
            if !same {
                *old = Some(record.clone());
                news.push(record.clone());
            }
        }
        news
    }
}

pub fn hash_records<T: Record>(records: &[T], hasher: &mut StateHasher) {
    for record in records {
        hasher.str(&serde_json::to_string(record).expect("records always convert to JSON"));
    }
}

/// The unused slot 0 of each list.
pub fn nobody() -> Person {
    Person {
        id: 0,
        name: String::new(),
        house: String::new(),
        kind: 0,
        civ: 0,
        region: 0,
        parent: 0,
        spouse: 0,
        note: String::new(),
        born_year: 0,
        died_year: Some(0),
    }
}

pub fn nowhere() -> Site {
    Site {
        id: 0,
        kind: 0,
        name: String::new(),
        civ: 0,
        region: 0,
        x: 0,
        y: 0,
        points: Vec::new(),
        built_year: 0,
        ended_year: Some(0),
    }
}

impl History {
    /// Adds a person born `age` years ago, living in the civ's capital.
    /// `house` is a family name, or empty.
    pub fn add_person(&mut self, kind: u8, civ: u16, house: &str, age: i32) -> u32 {
        let name = self.namer.person(self.civ(civ).culture);
        self.add_named_person(kind, civ, &name, house, age)
    }

    pub fn add_named_person(
        &mut self,
        kind: u8,
        civ: u16,
        name: &str,
        house: &str,
        age: i32,
    ) -> u32 {
        let id = self.persons.len() as u32;
        let region = self.civ(civ).home;
        self.persons.push(Person {
            id,
            name: name.to_owned(),
            house: house.to_owned(),
            kind,
            civ,
            region,
            born_year: self.year - age,
            died_year: None,
            ..nobody()
        });
        self.living.push(id);
        id
    }

    pub fn person(&self, id: u32) -> &Person {
        &self.persons[id as usize]
    }

    pub fn person_mut(&mut self, id: u32) -> &mut Person {
        &mut self.persons[id as usize]
    }

    /// "Name House", or just the name.
    pub fn full_name(&self, id: u32) -> String {
        let person = self.person(id);
        if person.house.is_empty() {
            person.name.clone()
        } else {
            format!("{} {}", person.name, person.house)
        }
    }

    /// Does nothing if the person is dead already.
    pub fn end_person(&mut self, id: u32) {
        let year = self.year;
        let person = self.person_mut(id);
        if person.died_year.is_none() {
            person.died_year = Some(year);
            self.living.retain(|&other| other != id);
        }
    }

    /// Everyone except rulers dies of old age here. `politics.rs` decides about rulers.
    pub fn grow_old(&mut self) {
        for id in self.living.clone() {
            let person = self.person(id);
            if person.kind == contract::person_kind::RULER {
                continue;
            }
            let age = self.year - person.born_year;
            let odds = 0.002 + 0.0035 * f64::from((age - 45).max(0));
            if age > 95 || self.dice.genius.chance(odds) {
                self.end_person(id);
            }
        }
    }

    /// Adds a site in the middle of a region. Pass region 0 for sites in space.
    pub fn add_site(&mut self, kind: u8, civ: u16, region: u16, name: String) -> u16 {
        let id = u16::try_from(self.sites.len()).expect("ran out of site ids");
        let (x, y) = match region {
            0 => (0, 0),
            _ => {
                let land = &self.world.regions[region as usize];
                (land.x, land.y)
            }
        };
        self.sites.push(Site {
            id,
            kind,
            name,
            civ,
            region,
            x,
            y,
            built_year: self.year,
            ended_year: None,
            ..nowhere()
        });
        id
    }

    pub fn end_site(&mut self, id: u16) {
        let year = self.year;
        let site = &mut self.sites[id as usize];
        site.ended_year.get_or_insert(year);
    }

    /// Standing sites of one kind, in id order.
    pub fn sites_of_kind(&self, kind: u8) -> impl Iterator<Item = &Site> {
        self.sites
            .iter()
            .filter(move |site| site.kind == kind && site.ended_year.is_none())
    }

    /// A realm's rulers as plain text, oldest first, with years and family links.
    /// Empty when the realm never had a ruler.
    pub fn genealogy_text(&self, civ: u16) -> String {
        let Some(record) = self.civs.get(civ as usize).filter(|_| civ != 0) else {
            return String::new();
        };
        let reigns = self.dynasty.reigns_of(civ);
        if reigns.is_empty() {
            return String::new();
        }
        let mut text = format!("Genealogy of {}\n", record.name);
        for (index, reign) in reigns.iter().enumerate() {
            let person = self.person(reign.person);
            let years = if reign.ended == 0 {
                format!("ruling since {}", reign.crowned)
            } else {
                format!("ruled {} to {}", reign.crowned, reign.ended)
            };
            let link = if person.parent == 0 {
                if index == 0 {
                    "First of the line.".to_owned()
                } else {
                    "Founder of a new line.".to_owned()
                }
            } else if index > 0 && reigns[index - 1].person == person.parent {
                format!("Child and heir of {}.", self.full_name(person.parent))
            } else {
                format!("Child of {}.", self.full_name(person.parent))
            };
            text.push_str(&format!(
                "{}. {}, born {}, {years}. {link}\n",
                index + 1,
                self.full_name(reign.person),
                person.born_year
            ));
        }
        text
    }
}
