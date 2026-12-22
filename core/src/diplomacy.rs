//! Who borders whom, and how they get along.

use std::collections::BTreeMap;

use crate::{
    contract::{self, biome, event, stage, status},
    hash::StateHasher,
    history::History,
};

/// Years a non-aggression pact usually holds.
const NAP_TERM: (i32, i32) = (30, 60);
/// Years before a pair may sign another pact after one ends.
const NAP_REST: i32 = 12;

pub struct War {
    pub name: String,
    pub attacker: u16,
    pub started: i32,
    /// Regions taken by the lower and the higher id.
    pub taken: [u32; 2],
}

pub struct Pact {
    pub status: u8,
    pub since: i32,
    /// -1 is hatred, 1 is friendship.
    pub warmth: f64,
    /// Nobody attacks before this year.
    pub truce: i32,
    /// Length of the shared border. 0 means out of touch.
    pub border: u32,
    /// A region both care about, usually on the border.
    pub focus: u16,
    /// Last year the non-aggression pact holds, or 0 when there is none.
    pub nap_until: i32,
    /// Earliest year the pair may sign another non-aggression pact.
    pub nap_next: i32,
    /// 0663: the last war ended with no winner, so the truce is only a ceasefire, which can break.
    pub ceasefire: bool,
    pub war: Option<War>,
}

impl Pact {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.bytes(&[self.status]);
        hasher.i32(self.since);
        hasher.f64(self.warmth);
        hasher.i32(self.truce);
        hasher.u32(self.border);
        hasher.u16(self.focus);
        hasher.i32(self.nap_until);
        hasher.i32(self.nap_next);
        hasher.bytes(&[u8::from(self.ceasefire)]);
        if let Some(war) = &self.war {
            hasher.str(&war.name);
            hasher.u16(war.attacker);
            hasher.i32(war.started);
            hasher.u32(war.taken[0]);
            hasher.u32(war.taken[1]);
        }
    }
}

pub fn pair(a: u16, b: u16) -> (u16, u16) {
    (a.min(b), a.max(b))
}

pub fn year_text(year: i32) -> String {
    let (count, era) = if year > 0 {
        (year, "CE")
    } else {
        (1 - year, "BCE")
    };
    if count >= 1_000 {
        format!("{},{:03} {era}", count / 1_000, count % 1_000)
    } else {
        format!("{count} {era}")
    }
}

impl History {
    /// Everyone this civ has met and still borders, in id order.
    pub fn contacts_of(&self, id: u16) -> Vec<u16> {
        self.pacts
            .iter()
            .filter(|(_, pact)| pact.border > 0)
            .filter_map(|(&(a, b), _)| match id {
                _ if id == a => Some(b),
                _ if id == b => Some(a),
                _ => None,
            })
            .collect()
    }

    pub fn status_between(&self, a: u16, b: u16) -> u8 {
        self.pacts
            .get(&pair(a, b))
            .map_or(status::NEUTRAL, |pact| pact.status)
    }

    pub fn deal_with_neighbors(&mut self) {
        self.find_borders();
        let pairs: Vec<(u16, u16)> = self.pacts.keys().copied().collect();
        for key in pairs {
            self.drift(key);
        }
    }

    fn find_borders(&mut self) {
        let mut borders: BTreeMap<(u16, u16), (u32, u16)> = BTreeMap::new();
        for region in 1..self.owner.len() {
            let owner = self.owner[region];
            if owner == 0 {
                continue;
            }
            let land = &self.world.regions[region];
            let links = land
                .neighbors
                .iter()
                .map(|&n| (n, 2))
                .chain(land.sea_links.iter().map(|&n| (n, 1)));
            for (n, weight) in links {
                let other = self.owner[n as usize];
                if other > owner {
                    let entry = borders.entry((owner, other)).or_insert((0, n));
                    entry.0 += weight;
                }
            }
        }
        for pact in self.pacts.values_mut() {
            pact.border = 0;
        }
        for (key, (border, focus)) in borders {
            let year = self.year;
            let pact = self.pacts.entry(key).or_insert(Pact {
                status: status::NEUTRAL,
                since: year,
                warmth: 0.0,
                truce: year + 5,
                border,
                focus,
                nap_until: 0,
                nap_next: 0,
                ceasefire: false,
                war: None,
            });
            pact.border = border;
            if self.owner[pact.focus as usize] != key.0 && self.owner[pact.focus as usize] != key.1
            {
                pact.focus = focus;
            }
        }
        // Out of touch for good: forget each other.
        let year = self.year;
        self.pacts
            .retain(|_, pact| pact.border > 0 || pact.war.is_some() || year < pact.truce + 60);
    }

    fn drift(&mut self, key: (u16, u16)) {
        let year = self.year;
        let (status_now, nap_until) = {
            let pact = &self.pacts[&key];
            (pact.status, pact.nap_until)
        };
        if status_now == status::WAR {
            if nap_until != 0 {
                self.end_nap(key, true);
            }
            return;
        }
        if nap_until != 0 && year >= nap_until {
            self.end_nap(key, false);
        }
        let nap_until = self.pacts[&key].nap_until;
        let active_nap = nap_until > year;
        if active_nap {
            let pact = self.pacts.get_mut(&key).expect("pair exists");
            pact.truce = pact.truce.max(nap_until);
        }
        let (a, b) = (self.civ(key.0), self.civ(key.1));
        let same_culture = a.culture == b.culture;
        let anger = a.temper + b.temper;
        let pact = &self.pacts[&key];
        let mut aim = 0.42 - 0.62 * anger;
        if same_culture {
            aim += 0.18;
        }
        if pact.status == status::TRADE {
            aim += 0.15;
        }
        if active_nap {
            aim += 0.08;
        }
        if pact.border == 0 {
            aim *= 0.3;
        }
        aim -= (f64::from(pact.border) / 60.0).min(0.25);
        aim += self.leaning(key.0, key.1);
        // An old feud poisons even a quiet border.
        aim -= 0.3 * self.rivalry_heat(key.0, key.1);
        let change = 0.02 * (aim - pact.warmth) + self.dice.diplomacy.range(-0.045, 0.045);
        let (warmth, now) = ((pact.warmth + change).clamp(-1.0, 1.0), pact.status);
        let in_touch = pact.border > 0;
        let long_enough = self.year - pact.since > 12;
        self.pacts.get_mut(&key).expect("pair exists").warmth = warmth;
        if !long_enough {
            return;
        }
        let next = match now {
            status::NEUTRAL if warmth > 0.22 && in_touch => Some(status::TRADE),
            status::NEUTRAL if warmth < -0.36 && in_touch => Some(status::RIVAL),
            status::TRADE if warmth > 0.52 && in_touch => Some(status::ALLIED),
            status::TRADE if warmth < -0.08 || !in_touch => Some(status::NEUTRAL),
            status::ALLIED if warmth < 0.18 => Some(status::TRADE),
            status::RIVAL if warmth > -0.12 || !in_touch => Some(status::NEUTRAL),
            _ => None,
        };
        if let Some(next) = next {
            self.set_status(key, next);
            self.announce(key, now, next);
        }
        self.offer_nap(key, warmth, active_nap);
    }

    /// A pair at peace may promise not to attack each other for a term.
    fn offer_nap(&mut self, key: (u16, u16), warmth: f64, active: bool) {
        let year = self.year;
        let (border, status_now, nap_until, nap_next, focus) = {
            let pact = &self.pacts[&key];
            (
                pact.border,
                pact.status,
                pact.nap_until,
                pact.nap_next,
                pact.focus,
            )
        };
        if active
            || nap_until != 0
            || border == 0
            || year < nap_next
            || warmth <= -0.25
            || !matches!(status_now, status::NEUTRAL | status::TRADE | status::RIVAL)
        {
            return;
        }
        let odds = if status_now == status::RIVAL {
            0.00025
        } else {
            0.0005
        };
        if !self.dice.diplomacy.chance(odds) {
            return;
        }
        let term = self.dice.diplomacy.between(NAP_TERM.0, NAP_TERM.1);
        let until = year + term;
        let roll = self.dice.diplomacy.below(3);
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.nap_until = until;
            pact.nap_next = 0;
            // The war system already honors a truce, so the promise needs no new hook there.
            pact.truce = pact.truce.max(until);
        }
        let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
        let text = match roll {
            0 => format!("*{a}* and *{b}* signed a non-aggression pact."),
            1 => format!("*{a}* and *{b}* signed a non-aggression pact for {term} years."),
            _ => format!("*{a}* and *{b}* drew up a non-aggression pact between their realms."),
        };
        // Long realm names would push the line past 120 characters and cut it short.
        let text = fits_or(text, || {
            format!("*{a}* and *{b}* signed a non-aggression pact.")
        });
        self.log_why(
            event::DIPLOMACY,
            &[key.0, key.1],
            focus,
            false,
            text,
            0,
            "a pledge not to make war",
        );
    }

    /// Ends a non-aggression pact, either by its term running out or by war.
    fn end_nap(&mut self, key: (u16, u16), violated: bool) {
        let year = self.year;
        let Some((focus, attacker)) = self
            .pacts
            .get(&key)
            .map(|pact| (pact.focus, pact.war.as_ref().map(|war| war.attacker)))
        else {
            return;
        };
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.nap_until = 0;
            pact.nap_next = year + NAP_REST;
            if violated {
                // A broken promise leaves a grievance even after the war is over.
                pact.warmth = (pact.warmth - 0.35).clamp(-1.0, 1.0);
            }
        }
        let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
        let roll = self.dice.diplomacy.below(3);
        let (text, why) = if violated {
            let violator = attacker.filter(|&id| id == key.0 || id == key.1);
            let text = match (violator, roll) {
                (Some(v), 0) => {
                    let (x, y) = if v == key.0 { (&a, &b) } else { (&b, &a) };
                    format!("*{x}* broke its non-aggression pact with *{y}* by going to war.")
                }
                (Some(v), 1) => {
                    let (x, y) = if v == key.0 { (&a, &b) } else { (&b, &a) };
                    format!("*{x}* went to war with *{y}*, breaking the non-aggression pact.")
                }
                (Some(v), _) => {
                    let x = if v == key.0 { &a } else { &b };
                    format!(
                        "The non-aggression pact of *{a}* and *{b}* died when *{x}* declared war."
                    )
                }
                (None, 0) => format!("War broke the non-aggression pact of *{a}* and *{b}*."),
                (None, 1) => {
                    format!("*{a}* and *{b}* went to war, against their non-aggression pact.")
                }
                (None, _) => {
                    format!("The non-aggression pact of *{a}* and *{b}* was broken by war.")
                }
            };
            let text = fits_or(text, || {
                format!("War broke the non-aggression pact of *{a}* and *{b}*.")
            });
            (text, "one side broke its word")
        } else {
            let text = match roll {
                0 => format!("The non-aggression pact of *{a}* and *{b}* ran out."),
                1 => format!("*{a}* and *{b}* let their non-aggression pact expire."),
                _ => format!(
                    "The non-aggression pact between *{a}* and *{b}* lapsed after its term."
                ),
            };
            let text = fits_or(text, || {
                format!("The non-aggression pact of *{a}* and *{b}* ran out.")
            });
            (text, "the agreed term ran out")
        };
        self.log_why(
            event::DIPLOMACY,
            &[key.0, key.1],
            focus,
            false,
            text,
            0,
            why,
        );
    }

    pub fn set_status(&mut self, key: (u16, u16), next: u8) {
        let year = self.year;
        let had_nap = self.pacts.get(&key).is_some_and(|pact| pact.nap_until != 0);
        if next == status::WAR && had_nap {
            self.end_nap(key, true);
        }
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.status = next;
            pact.since = year;
        }
    }

    /// Most shifts pass quietly. Pacts, alliances and broken ones are news.
    fn announce(&mut self, key: (u16, u16), before: u8, now: u8) {
        let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
        let region = self.pacts[&key].focus;
        let roll = self.dice.diplomacy.below(3);
        let feared = self.mind(key.0).fears;
        let shared = feared != 0 && feared == self.mind(key.1).fears;
        let (major, text) = match (before, now) {
            (_, status::ALLIED) if shared && roll > 0 => {
                let c = self.civ(feared).name.clone();
                let text = match roll {
                    1 => format!("Fear of *{c}* drove *{a}* and *{b}* into an alliance."),
                    _ => format!("*{a}* and *{b}* swore to stand together against *{c}*."),
                };
                (true, text)
            }
            (_, status::ALLIED) => (
                true,
                match roll {
                    0 => format!("*{a}* and *{b}* swore an alliance."),
                    1 => format!("A royal marriage bound *{a}* to *{b}*."),
                    _ => format!("*{a}* and *{b}* promised to defend each other."),
                },
            ),
            (status::NEUTRAL, status::TRADE) => (
                false,
                match roll {
                    0 => format!("*{a}* and *{b}* signed a trade pact."),
                    1 => format!("Merchants opened a road between *{a}* and *{b}*."),
                    _ => format!("*{a}* and *{b}* exchanged envoys and gifts."),
                },
            ),
            (status::ALLIED, _) => (
                false,
                format!("The alliance of *{a}* and *{b}* came undone."),
            ),
            (_, status::RIVAL) if roll == 0 => (false, {
                let place = self.region_name(region).to_owned();
                match self.dice.diplomacy.below(16) {
                    0 | 1 => format!("*{a}* and *{b}* quarreled over {place}."),
                    2 => format!("Riders of *{a}* and *{b}* clashed near {place}."),
                    3 => format!("*{a}* sent back the envoys of *{b}* without an answer."),
                    4 => format!("*{b}* closed its roads to the merchants of *{a}*."),
                    5 => format!("Both *{a}* and *{b}* claimed {place}, and neither gave way."),
                    6 => format!("An insult at a feast turned *{a}* and *{b}* into rivals."),
                    7 => format!("*{a}* accused *{b}* of raiding farms around {place}."),
                    _ => return,
                }
            }),
            _ => return,
        };
        let same = self.civ(key.0).culture == self.civ(key.1).culture;
        let why = match now {
            status::ALLIED if shared => "a common fear of a stronger neighbour",
            status::ALLIED if same => "one culture and years of trade",
            status::ALLIED => "years of trade and good will on the border",
            status::TRADE if before == status::ALLIED => "good will had worn thin",
            status::TRADE => "profit for both from a shared border",
            status::RIVAL => "quarrels along the border",
            _ if before == status::ALLIED => "good will had worn thin",
            _ => "the quarrel cooled",
        };
        self.log_why(
            event::DIPLOMACY,
            &[key.0, key.1],
            region,
            major,
            text,
            0,
            why,
        );
    }

    pub fn relations_of(&self, id: u16) -> Vec<contract::Relation> {
        let mut list: Vec<(u32, contract::Relation)> = self
            .pacts
            .iter()
            .filter(|(key, pact)| {
                (key.0 == id || key.1 == id) && (pact.border > 0 || pact.war.is_some())
            })
            .map(|(key, pact)| {
                let other = if key.0 == id { key.1 } else { key.0 };
                (
                    pact.border,
                    contract::Relation {
                        civ: other,
                        status: pact.status,
                        since_year: pact.since,
                        note: self.describe(id, other, pact),
                    },
                )
            })
            .collect();
        list.sort_by_key(|(border, relation)| (std::cmp::Reverse(*border), relation.civ));
        list.into_iter().map(|(_, relation)| relation).collect()
    }

    fn describe(&self, id: u16, other: u16, pact: &Pact) -> String {
        if pact.status != status::WAR && self.year < pact.nap_until {
            return format!("Non-aggression until {}", year_text(pact.nap_until));
        }
        match pact.status {
            status::WAR => match &pact.war {
                Some(war) => {
                    let years = self.year - war.started + 1;
                    format!("{}, year {years}", war.name)
                }
                None => "At war".to_owned(),
            },
            status::ALLIED => format!("Pact since {}", year_text(pact.since)),
            status::TRADE => format!(
                "{} for {}",
                self.goods(id),
                self.goods(other).to_lowercase()
            ),
            status::RIVAL => format!("Both claim {}", self.region_name(pact.focus)),
            _ if self.year < pact.truce => format!("Truce until {}", year_text(pact.truce)),
            _ if self.civ(other).stage == stage::CHIEFDOM => "Wary neighbors".to_owned(),
            _ => "Shared border".to_owned(),
        }
    }

    /// What a realm is known for, based on its homeland.
    fn goods(&self, id: u16) -> &'static str {
        let home = &self.world.regions[self.civ(id).home as usize];
        match home.biome {
            _ if home.coast && id.is_multiple_of(2) => "Salt fish",
            biome::GRASSLAND => "Grain",
            biome::STEPPE => "Horses",
            biome::FOREST => "Timber",
            biome::JUNGLE => "Spices",
            biome::DESERT => "Glass",
            biome::MOUNTAIN => "Ore",
            _ => "Furs",
        }
    }
}

/// The line as it is if it fits in an event's 120 characters, or a shorter wording.
fn fits_or(text: String, shorter: impl FnOnce() -> String) -> String {
    if text.chars().count() <= 120 {
        text
    } else {
        shorter()
    }
}
