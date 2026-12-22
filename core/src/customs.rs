//! How ordinary people live in a realm: how long, how schooled, how free and how hard they work.
//!
//! Nothing here pushes on the rest of the world. It reads what the realm really is (knowledge,
//! government, wealth, stability, the medicine and crops of `livelihood.rs`, plague, hunger and
//! war) and keeps a small record of the turning points, so the page can show them:
//!
//! - **Life expectancy** is worked out every year from the age, medicine and wealth, less what
//!   plague, hunger and war took that year. A value is kept for every decade.
//! - **Women's rights** climb in steps, at different times in different realms.
//! - **Bondage** (debt, serfdom, slavery) starts with the first writing realms. Later a movement
//!   grows against it and it ends by law. The log says so plainly.
//! - **Schools and child work**: a school law, and a ban on children in factories.
//! - **Hours** follow the age and the government.
//!
//! The log gets a few lines per realm over its life, never more.

use crate::{
    contract::{self, event, government, stage},
    hash::StateHasher,
    history::History,
};

const NONE: i32 = i32::MIN;

// Flags on a realm's record.
const DECIDED: u8 = 1;
const MOVEMENT: u8 = 2;
const SCHOOL_LAW: u8 = 4;
const SEEN: u8 = 8;

/// Knowledge a realm needs before women can win each next step of rights.
const WOMEN_AT: [f64; 5] = [2.0, 3.0, 4.0, 4.6, 5.2];

/// Years between one famine proverb and the next in the same realm.
const FAMINE_MEMORY_GAP: i32 = 120;

/// Years between one story of bad coin and the next in the same realm.
const COIN_MEMORY_GAP: i32 = 150;

#[derive(Clone)]
struct Ways {
    flags: u8,
    life: f64,
    schooling: f64,
    women: u8,
    bondage: u8,
    bondage_ended: i32,
    banned: i32,
    /// Year of the last famine proverb or custom, or NONE.
    famine_told: i32,
    /// Year of the last custom or proverb about bad coin, or NONE.
    coin_told: i32,
    hours: f64,
    /// One value per decade, like the realm's population record.
    history: Vec<u8>,
}

impl Default for Ways {
    fn default() -> Self {
        Ways {
            flags: 0,
            life: 27.0,
            schooling: 0.0,
            women: 0,
            bondage: 0,
            bondage_ended: NONE,
            banned: NONE,
            famine_told: NONE,
            coin_told: NONE,
            hours: 48.0,
            history: Vec::new(),
        }
    }
}

#[derive(Default)]
pub struct CustomsState {
    ways: Vec<Ways>,
}

impl CustomsState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for w in &self.ways {
            hasher.bytes(&[w.flags, w.women, w.bondage]);
            hasher.f64(w.life);
            hasher.f64(w.schooling);
            hasher.f64(w.hours);
            hasher.i32(w.bondage_ended);
            hasher.i32(w.banned);
            hasher.i32(w.famine_told);
            hasher.i32(w.coin_told);
            hasher.bytes(&w.history);
        }
    }
}

/// How willing a government is to reform: 1 is average.
fn reform(gov: u8) -> f64 {
    match gov {
        government::DEMOCRACY => 1.8,
        government::REPUBLIC => 1.4,
        government::MONARCHY => 0.9,
        government::EMPIRE => 0.8,
        government::DICTATORSHIP => 0.7,
        government::THEOCRACY => 0.6,
        _ => 0.5,
    }
}

/// Years a newborn can hope for from the age alone.
fn life_base(k: f64) -> f64 {
    let low = 27.0 + 3.0 * k.min(3.0);
    if k <= 3.0 {
        low
    } else if k <= 5.0 {
        36.0 + 10.0 * (k - 3.0)
    } else {
        56.0 + 12.0 * (k - 5.0)
    }
}

/// Hours of work a week, by age.
fn hours_base(k: f64) -> f64 {
    const POINTS: [f64; 8] = [48.0, 54.0, 58.0, 62.0, 72.0, 56.0, 44.0, 38.0];
    let low = (k.floor() as usize).min(7);
    let high = (low + 1).min(7);
    POINTS[low] + (POINTS[high] - POINTS[low]) * (k - low as f64).clamp(0.0, 1.0)
}

impl History {
    /// 0385: the share of children schooled in a realm, 0 to 1.
    pub fn schooling_of(&self, id: u16) -> f64 {
        self.customs
            .ways
            .get(id as usize)
            .map_or(0.0, |w| w.schooling)
    }

    /// Once a year, after the totals.
    pub fn keep_customs(&mut self) {
        let slots = self.civs.len();
        self.customs.ways.resize_with(slots, Ways::default);
        let decade = (self.year - contract::START_YEAR) % 10 == 0;
        for id in self.alive.clone() {
            self.live_by_custom(id);
            if decade {
                // Keep step with the population record, whatever put its first values there.
                let want = self.civs[id as usize].record.len();
                let w = &mut self.customs.ways[id as usize];
                if want == 0 {
                    w.history.clear();
                    continue;
                }
                while w.history.len() >= want {
                    w.history.remove(0);
                }
                while w.history.len() + 1 < want {
                    w.history.push(w.life.round() as u8);
                }
                w.history.push(w.life.round() as u8);
            }
        }
    }

    fn live_by_custom(&mut self, id: u16) {
        let civ = self.civ(id);
        let (k, gov, stability, wealth, weariness) = (
            civ.knowledge,
            civ.government,
            civ.stability,
            civ.wealth,
            civ.weariness,
        );
        let is_tribe = civ.stage == stage::TRIBE;
        let facts = self.life_facts(id);
        let (medicine, hunger, plague, sick, famine) =
            facts.as_ref().map_or((0.0, 0.0, false, false, false), |f| {
                (
                    f.medicine,
                    f.hunger,
                    f.plague_year == self.year,
                    self.year < f.sick_until,
                    self.year < f.famine_until,
                )
            });
        let mut shock = 0.0;
        if plague {
            shock += 10.0 * (1.0 - 0.7 * medicine);
        }
        if sick {
            shock += 3.0;
        }
        if famine {
            shock += 6.0;
        }
        shock += 9.0 * (hunger * 3.0).min(1.0) + 2.0 * weariness.min(2.0);
        let life = life_base(k)
            + 8.0 * medicine
            + 2.0 * libm::log10(wealth.max(1.0))
            + (stability - 0.5) * 6.0
            - shock;
        let hours = hours_base(k)
            + if k >= 4.0 && matches!(gov, government::DEMOCRACY | government::REPUBLIC) {
                -4.0
            } else if gov == government::DICTATORSHIP {
                4.0
            } else {
                0.0
            };
        {
            let w = &mut self.customs.ways[id as usize];
            w.life = life.clamp(12.0, 90.0).round();
            w.hours = hours.round();
        }
        if is_tribe {
            return;
        }
        let first = self.customs.ways[id as usize].flags & SEEN == 0;
        if first {
            self.first_sight(id);
        }
        self.remember_famine(id, hunger, famine);
        self.remember_bad_coin(id);
        self.reform_women(id);
        self.reform_bondage(id);
        self.reform_work(id);
        self.reform_school(id);
    }

    /// A realm that appears already advanced starts where its age puts it.
    fn first_sight(&mut self, id: u16) {
        let k = self.civ(id).knowledge;
        let w = &mut self.customs.ways[id as usize];
        w.flags |= SEEN;
        w.women = WOMEN_AT.iter().take_while(|&&need| k >= need + 0.8).count() as u8;
        w.schooling = (k - 1.3).max(0.0) / 8.0;
        if k >= 5.0 {
            w.flags |= DECIDED | MOVEMENT | SCHOOL_LAW;
        }
    }

    fn report_custom(&mut self, id: u16, major: bool, texts: &[String], why: &str) {
        // Small realms change their ways too, but only the larger ones make the log.
        if !major && self.civ(id).regions < 5 {
            return;
        }
        let start = self.dice.customs.below(texts.len() as u32) as usize;
        let Some(text) = (0..texts.len())
            .map(|i| &texts[(start + i) % texts.len()])
            .find(|text| {
                let len = text.chars().count();
                len <= 120 && !text.contains("**") && !text.contains("  ")
            })
            .cloned()
        else {
            return;
        };
        let region = self.civ(id).home;
        self.log(event::POLITICS, &[id], region, major, text);
        self.set_last_why(0, why);
    }

    fn reform_women(&mut self, id: u16) {
        let civ = self.civ(id);
        let (k, gov, stability) = (civ.knowledge, civ.government, civ.stability);
        let level = self.customs.ways[id as usize].women as usize;
        if level >= 5 || k < WOMEN_AT[level] {
            return;
        }
        if !self
            .dice
            .customs
            .chance(0.012 * reform(gov) * (0.5 + stability))
        {
            return;
        }
        self.customs.ways[id as usize].women += 1;
        let name = self.civ(id).name.clone();
        let texts: Vec<String> = match level + 1 {
            4 => vec![
                format!("Women of *{name}* won the vote in local matters."),
                format!("*{name}* let women vote in town councils, after years of petitions."),
                format!("After a long campaign, women in *{name}* gained a first vote."),
            ],
            5 => vec![
                format!("*{name}* gave women equal rights before the law."),
                format!(
                    "The last laws that treated women differently were struck from the books of *{name}*."
                ),
                format!("Women in *{name}* won the right to vote and to hold any office."),
            ],
            _ => return,
        };
        self.report_custom(
            id,
            level + 1 == 5,
            &texts,
            if level + 1 == 5 {
                "a long campaign for equal rights"
            } else {
                "years of petitions by women"
            },
        );
    }

    /// A hungry year leaves a proverb or a habit behind, now and then.
    fn remember_famine(&mut self, id: u16, hunger: f64, famine: bool) {
        if !famine && hunger < 0.15 {
            return;
        }
        let year = self.year;
        let told = self.customs.ways[id as usize].famine_told;
        if year.saturating_sub(told) < FAMINE_MEMORY_GAP {
            return;
        }
        if self.civ(id).regions < 5 {
            return;
        }
        self.customs.ways[id as usize].famine_told = year;
        let name = self.civ(id).name.clone();
        let texts = vec![
            format!("After the lean years, *{name}* kept a custom of sharing the last loaf."),
            format!("Hunger taught *{name}* a proverb: count the grain twice before winter."),
            format!("Since the famine, *{name}* has kept a custom of saving bread for guests."),
            format!("The famine gave *{name}* a proverb: a full granary is a wall against hunger."),
            format!("In *{name}*, the lean years are remembered whenever bread is shared."),
        ];
        self.report_custom(
            id,
            false,
            &texts,
            if famine {
                "a famine within living memory"
            } else {
                "several hungry years"
            },
        );
    }

    /// Years of bad coin leave a proverb or a habit behind, now and then.
    fn remember_bad_coin(&mut self, id: u16) {
        if self.debasement(id) < 0.2 {
            return;
        }
        let year = self.year;
        let told = self.customs.ways[id as usize].coin_told;
        if told != NONE && year - told < COIN_MEMORY_GAP {
            return;
        }
        if self.civ(id).regions < 5 {
            return;
        }
        self.customs.ways[id as usize].coin_told = year;
        let name = self.civ(id).name.clone();
        let texts = vec![
            format!("After the bad coin, *{name}* kept a custom of weighing every coin it took."),
            format!("The debased years gave *{name}* a proverb: trust the scale, not the stamp."),
            format!("In *{name}*, people still bite each coin before they take it."),
            format!(
                "Since the coin was debased, *{name}* has kept old coin hidden under the hearth."
            ),
            format!("The bad years are remembered in *{name}* whenever a coin rings false."),
        ];
        self.report_custom(id, false, &texts, "the coin had been debased");
    }

    fn reform_bondage(&mut self, id: u16) {
        let civ = self.civ(id);
        let (k, gov, stability) = (civ.knowledge, civ.government, civ.stability);
        let flags = self.customs.ways[id as usize].flags;
        if flags & DECIDED == 0 && k >= 1.0 {
            // Once, as writing and cities arrive: how, if at all, labor is bound.
            let roll = self.dice.customs.below(10);
            let w = &mut self.customs.ways[id as usize];
            w.flags |= DECIDED;
            w.bondage = if k >= 4.5 {
                0
            } else {
                match roll {
                    0..=3 => 3,
                    4..=6 => 2,
                    _ => 1,
                }
            };
        }
        let bondage = self.customs.ways[id as usize].bondage;
        if bondage == 0 {
            return;
        }
        if bondage == 3 && k >= 2.0 && self.dice.customs.chance(0.004) {
            self.customs.ways[id as usize].bondage = 2;
        }
        let name = self.civ(id).name.clone();
        if flags & MOVEMENT == 0 && k >= 4.0 && self.dice.customs.chance(0.012 * reform(gov)) {
            self.customs.ways[id as usize].flags |= MOVEMENT;
            let texts = vec![
                format!("Preachers and writers in *{name}* began a campaign to end bondage."),
                format!("Petitions against bondage reached the council of *{name}*."),
                format!("A movement in *{name}* demanded an end to owning people."),
            ];
            self.report_custom(id, false, &texts, "new ideas about freedom and work");
            return;
        }
        let moving = flags & MOVEMENT != 0;
        let chance = if k >= 6.2 {
            0.3
        } else if moving {
            0.05 * (0.5 + stability) * reform(gov)
        } else {
            0.0
        };
        if chance > 0.0 && self.dice.customs.chance(chance) {
            let year = self.year;
            let w = &mut self.customs.ways[id as usize];
            w.bondage = 0;
            w.bondage_ended = year;
            let texts = vec![
                format!("*{name}* outlawed bondage. Many of the freed had no land and no pay."),
                format!("Bondage ended by law in *{name}*, after a long struggle."),
                format!("The council of *{name}* freed all who were held in bondage."),
            ];
            self.report_custom(
                id,
                true,
                &texts,
                if k >= 6.2 {
                    "modern ideas left no room for bondage"
                } else {
                    "years of campaigning against bondage"
                },
            );
        }
    }

    fn reform_work(&mut self, id: u16) {
        let civ = self.civ(id);
        let (k, gov) = (civ.knowledge, civ.government);
        if self.customs.ways[id as usize].banned != NONE || k < 4.2 {
            return;
        }
        let chance = if k >= 5.9 { 0.2 } else { 0.025 * reform(gov) };
        if !self.dice.customs.chance(chance) {
            return;
        }
        self.customs.ways[id as usize].banned = self.year;
        let name = self.civ(id).name.clone();
        let texts = vec![
            format!("*{name}* barred young children from factory work."),
            format!("A law in *{name}* forbade the hiring of children in mills and mines."),
            format!(
                "Inspectors in *{name}* were given the power to close mills that used children."
            ),
        ];
        self.report_custom(id, false, &texts, "mills full of child workers");
    }

    fn reform_school(&mut self, id: u16) {
        let civ = self.civ(id);
        let (k, gov, stability, wealth) =
            (civ.knowledge, civ.government, civ.stability, civ.wealth);
        let mut law = self.customs.ways[id as usize].flags & SCHOOL_LAW != 0;
        if !law && k >= 4.4 && self.dice.customs.chance(0.03 * reform(gov)) {
            self.customs.ways[id as usize].flags |= SCHOOL_LAW;
            law = true;
            let name = self.civ(id).name.clone();
            let texts = vec![
                format!("*{name}* made school compulsory for children."),
                format!("A school law in *{name}* put every child on a bench."),
                format!(
                    "*{name}* opened free schools in every town and required children to attend."
                ),
            ];
            self.report_custom(id, false, &texts, "a need for workers who could read");
        }
        // Reach of schools: what the age allows, what the realm can pay, and the law.
        let reach = ((k - 1.3) / 3.9).clamp(0.0, 1.0);
        let means = (libm::log10(wealth.max(1.0)) / 2.5).clamp(0.2, 1.0);
        let mut target = reach * means * (0.6 + 0.4 * stability);
        if law {
            target = target.max(0.9 * reach);
        }
        let w = &mut self.customs.ways[id as usize];
        w.schooling = (w.schooling + (target - w.schooling) * 0.05).clamp(0.0, 1.0);
    }

    /// The record of a realm's everyday life, for the page.
    pub fn life_of(&self, id: u16) -> contract::Livelihood {
        let w = self
            .customs
            .ways
            .get(id as usize)
            .cloned()
            .unwrap_or_default();
        let mut history = w.history;
        if let Some(civ) = self.civs.get(id as usize) {
            let want = civ.record.len();
            if history.len() > want {
                history.drain(0..history.len() - want);
            }
            while history.len() < want {
                history.insert(0, w.life.round().clamp(12.0, 90.0) as u8);
            }
        }
        contract::Livelihood {
            life_expectancy: w.life.round().clamp(12.0, 90.0) as u8,
            life_history: history,
            schooling: (w.schooling * 100.0).round() / 100.0,
            women_rights: w.women,
            bondage: w.bondage,
            bondage_ended: (w.bondage_ended != NONE).then_some(w.bondage_ended),
            child_work_banned: (w.banned != NONE).then_some(w.banned),
            work_hours: w.hours.round().clamp(0.0, 255.0) as u8,
            staple: self
                .life_facts(id)
                .map(|f| f.staple.to_owned())
                .unwrap_or_default(),
        }
    }
}

#[cfg(test)]
mod schooling_tests {
    use crate::{
        history::History,
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    /// 0385: by the industrial age some realms school their children, and the learning code reads it.
    #[test]
    fn schooled_realms_exist_later() {
        let mut namer = Namer::new(Rng::new(42, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(42, Stream::Terrain), &mut namer);
        let mut h = History::new(42, world, namer);
        for _ in 0..4_800 {
            h.tick();
        }
        let schooled = h
            .realms()
            .into_iter()
            .filter(|&id| h.schooling_of(id) > 0.05)
            .count();
        assert!(schooled > 0, "no realm schools its children by year 1800");
        assert!(
            h.realms()
                .into_iter()
                .all(|id| (0.0..=1.0).contains(&h.schooling_of(id)))
        );
    }
}
