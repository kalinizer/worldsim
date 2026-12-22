//! Food, health and what lies under the ground.
//!
//! Three things people live on, tied to the land they stand on:
//!
//! - **The ground.** Copper, iron, gold, coal and oil lie where the economy put them.
//!   A mine opens once its owner knows how, pays its owner, and runs out. Gold makes
//!   boomtowns, oil makes rich and restless states, and the world has its oil shocks.
//! - **The fields and the sea.** Every land grows the crops that suit its soil and
//!   climate. Crops cross oceans by trade and colony. Terraces, canals, paddies,
//!   granaries, fishing fleets, blights and thirst change what a region feeds.
//! - **Health.** Herbs, hospitals, surgery, vaccines and antibiotics soften plagues
//!   (see the hooks in `disasters.rs`). Gates, quarantine and exposure change how
//!   they spread. Foul water, scurvy and sickness from herds have their own causes.

use std::collections::BTreeMap;

use crate::{
    contract::{age, biome, event, land_state, size, stage, status},
    economy::Good,
    effects::Effect,
    hash::StateHasher,
    history::{History, trace},
    worldgen::latitude,
};

const CROPS: usize = 6;
const WHEAT: usize = 0;
const RICE: usize = 1;
const MAIZE: usize = 2;
const POTATO: usize = 3;
const MILLET: usize = 4;
const CASSAVA: usize = 5;
const CROP_NAMES: [&str; CROPS] = ["wheat", "rice", "maize", "potatoes", "millet", "cassava"];
/// Years a new crop needs to spread through a whole land.
const ADOPTION: f64 = 40.0;
/// How much of a region's famine stress fades in a year without hunger.
const FAMINE_RECOVERY: f64 = 0.05;
/// The most famine stress a region can hold.
const FAMINE_CAP: f64 = 1.5;

// Marks on a region.
const TERRACE: u16 = 1;
const CANAL: u16 = 2;
const PADDY: u16 = 4;
const GRANARY: u16 = 8;
const MILL: u16 = 16;
const DAM: u16 = 32;
const HOSPITAL: u16 = 64;
const FLEET: u16 = 128;
const MINE: u16 = 256;
const SPENT: u16 = 512;
const GATED: u16 = 1024;
const COLLAPSED: u16 = 2048;
const BOOMTOWN: u16 = 4096;
const METHODS: u16 = TERRACE | CANAL | PADDY;

// What a civ has learned.
const HERBS: u16 = 1;
const HOSPITALS: u16 = 2;
const SURGERY: u16 = 4;
const VACCINES: u16 = 8;
const ANTIBIOTICS: u16 = 16;
const ROTATION: u16 = 32;
const FERTILIZER: u16 = 64;
const TRACTORS: u16 = 128;
const SEWERS: u16 = 256;
const CITRUS: u16 = 512;
const QUARANTINE: u16 = 1024;
const SCURVY_SEEN: u16 = 2048;
const WATER_SEEN: u16 = 4096;
const AGED: u16 = 8192;

// Stories a civ has had told about it.
const TOLD_CURSE: u32 = 1;
const TOLD_SALT: u32 = 2;
const TOLD_RESIST: u32 = 4;
const TOLD_HALF: u32 = 8;
const TOLD_AGED: u32 = 16;
const TOLD_WHALES: u32 = 32;
const TOLD_TERRACE: u32 = 64;
const TOLD_CANAL: u32 = 128;
const TOLD_PADDY: u32 = 256;

// Stories counted across the world, next to the lore bits (0 to 13).
const COOL_GRANARY: usize = 0;
const COOL_FISH: usize = 1;
const COOL_GATES: usize = 2;
const COOL_CANAL: usize = 3;

const STORY_DAM: usize = 14;
const STORY_CRISIS: usize = 15;
const STORY_WHALES: usize = 16;
const STORY_COVERAGE: usize = 17;
const STORY_RESIST: usize = 18;
const STORY_QUARANTINE: usize = 19;

/// Good, knowledge needed, years a mine lasts at a gentle pace, wealth it gives, name.
const MINES: [(Good, f64, f64, f64, &str); 5] = [
    (Good::Oil, 4.1, 170.0, 3.0, "oil"),
    (Good::Gold, 1.0, 130.0, 2.5, "gold"),
    (Good::Coal, 3.3, 380.0, 2.0, "coal"),
    (Good::Iron, 1.3, 520.0, 1.5, "iron"),
    (Good::Copper, 0.9, 320.0, 1.0, "copper"),
];

/// Lore, knowledge needed, chance per year once it is within reach, chance it is told.
const LORE: [(u16, f64, f64, f64); 8] = [
    (HERBS, 0.9, 0.03, 0.3),
    (HOSPITALS, 2.3, 0.03, 0.6),
    (ROTATION, 2.4, 0.03, 0.4),
    (SURGERY, 4.3, 0.04, 0.6),
    (VACCINES, 4.85, 0.04, 1.0),
    (FERTILIZER, 4.9, 0.04, 0.8),
    (TRACTORS, 5.4, 0.04, 0.3),
    (ANTIBIOTICS, 5.7, 0.05, 1.0),
];

#[derive(Clone)]
struct Books {
    lore: u16,
    told: u32,
    /// Last year of the stories that must not repeat too soon: stores, fish, gates, canals.
    cool: [i32; 4],
    // Counted again each year or every few years.
    rent: f64,
    oil: f64,
    coal: f64,
    gold: f64,
    hunger: f64,
    gated: u8,
    coast: bool,
    cold_coast: bool,
    salt: bool,
    salted: bool,
    woods: u16,
    cleared: u16,
    short: bool,
    // Slow things.
    resist: f64,
    coverage: f64,
    plague_seen: i32,
    famine_until: i32,
    /// Year of the last famine story told with a death toll.
    starved_told: i32,
    sick_until: i32,
    scurvy_until: i32,
    whaling_until: i32,
    short_told: i32,
}

impl Default for Books {
    fn default() -> Books {
        Books {
            lore: 0,
            told: 0,
            cool: [i32::MIN; 4],
            rent: 0.0,
            oil: 0.0,
            coal: 0.0,
            gold: 0.0,
            hunger: 0.0,
            gated: 0,
            coast: false,
            cold_coast: false,
            salt: false,
            salted: false,
            woods: 0,
            cleared: 0,
            short: false,
            resist: 0.0,
            coverage: 0.0,
            plague_seen: i32::MIN,
            famine_until: i32::MIN,
            starved_told: i32::MIN,
            sick_until: i32::MIN,
            scurvy_until: i32::MIN,
            whaling_until: i32::MIN,
            short_told: i32::MIN,
        }
    }
}

#[derive(Default)]
pub struct LivelihoodState {
    // Per region.
    works: Vec<u16>,
    /// Which of `MINES` lies here, plus one. 0 is none.
    mine: Vec<u8>,
    ore: Vec<f64>,
    grain: Vec<f64>,
    /// 0 to 1 for woods, or -1 where nothing grows tall.
    wood: Vec<f64>,
    fish: Vec<f64>,
    exposure: Vec<u8>,
    was_sick: Vec<bool>,
    scar: Vec<f64>,
    scar_until: Vec<i32>,
    gate_until: Vec<i32>,
    /// How hard hunger has hit each region, 0 when fed. It feeds the next famine
    /// and thins the harvest until the land recovers.
    famine: Vec<f64>,
    relief: Vec<f64>,
    shield: Vec<f64>,
    farm: Vec<f64>,
    thirst: Vec<bool>,
    hilly: Vec<bool>,
    fit: Vec<[f64; CROPS]>,
    // Per land.
    learned: Vec<[i32; CROPS]>,
    ramp: Vec<[f64; CROPS]>,
    sites: Vec<u16>,
    river_pairs: Vec<(u16, u16)>,
    quarrels: BTreeMap<(u16, u16), i32>,
    squabbles: BTreeMap<(u16, u16), i32>,
    books: Vec<Books>,
    /// How many civs have had each story so far, so only the first few make the log.
    counts: [u8; 24],
    next_crisis: i32,
    crisis_until: i32,
    crossed: bool,
}

impl LivelihoodState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for region in 0..self.works.len() {
            hasher.u16(self.works[region]);
            hasher.bytes(&[self.mine[region], self.exposure[region]]);
            hasher.bytes(&[
                u8::from(self.was_sick[region]),
                u8::from(self.thirst[region]),
            ]);
            for value in [
                self.ore[region],
                self.grain[region],
                self.wood[region],
                self.fish[region],
                self.scar[region],
                self.famine[region],
                self.relief[region],
                self.shield[region],
                self.farm[region],
            ] {
                hasher.f64(value);
            }
            hasher.i32(self.scar_until[region]);
            hasher.i32(self.gate_until[region]);
        }
        for years in &self.learned {
            for &year in years {
                hasher.i32(year);
            }
        }
        for (&(a, b), &until) in self.quarrels.iter().chain(&self.squabbles) {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(until);
        }
        for b in &self.books {
            hasher.u16(b.lore);
            hasher.u32(b.told);
            for year in b.cool {
                hasher.i32(year);
            }
            for value in [
                b.rent, b.oil, b.coal, b.gold, b.hunger, b.resist, b.coverage,
            ] {
                hasher.f64(value);
            }
            hasher.bytes(&[
                b.gated,
                u8::from(b.coast),
                u8::from(b.cold_coast),
                u8::from(b.salt),
                u8::from(b.salted),
                u8::from(b.short),
            ]);
            hasher.u16(b.woods);
            hasher.u16(b.cleared);
            for year in [
                b.plague_seen,
                b.famine_until,
                b.starved_told,
                b.sick_until,
                b.scurvy_until,
                b.whaling_until,
                b.short_told,
            ] {
                hasher.i32(year);
            }
        }
        hasher.bytes(&self.counts);
        hasher.i32(self.next_crisis);
        hasher.i32(self.crisis_until);
        hasher.bytes(&[u8::from(self.crossed)]);
    }
}

/// How well a crop grows in a place, 0 to 1.
fn fit(crop: usize, b: u8, river: bool, coast: bool, lat: f64) -> f64 {
    let wet = river || coast;
    let base = match (crop, b) {
        (WHEAT, biome::GRASSLAND) => 1.0,
        (WHEAT, biome::STEPPE) => 0.6,
        (WHEAT, biome::FOREST) => 0.5,
        (WHEAT, biome::MOUNTAIN) => 0.3,
        (WHEAT, biome::DESERT | biome::JUNGLE) => 0.2,
        (WHEAT, biome::TUNDRA) => 0.15,
        (RICE, biome::JUNGLE) => {
            if river {
                1.0
            } else {
                0.8
            }
        }
        (RICE, biome::GRASSLAND) => {
            if wet {
                0.8
            } else {
                0.3
            }
        }
        (RICE, biome::FOREST) => 0.15 + if river { 0.35 } else { 0.0 },
        (MAIZE, biome::GRASSLAND) => 0.85,
        (MAIZE, biome::STEPPE | biome::JUNGLE) => 0.7,
        (MAIZE, biome::FOREST) => 0.5,
        (MAIZE, biome::DESERT | biome::MOUNTAIN) => 0.3,
        (POTATO, biome::MOUNTAIN) => 0.95,
        (POTATO, biome::TUNDRA) => 0.85,
        (POTATO, biome::FOREST) => 0.8,
        (POTATO, biome::GRASSLAND) => 0.6,
        (POTATO, biome::STEPPE) => 0.55,
        (POTATO, biome::SNOW) => 0.4,
        (POTATO, biome::JUNGLE) => 0.15,
        (MILLET, biome::STEPPE) => 1.0,
        (MILLET, biome::DESERT) => 0.6,
        (MILLET, biome::GRASSLAND) => 0.55,
        (MILLET, biome::JUNGLE | biome::FOREST | biome::MOUNTAIN) => 0.3,
        (CASSAVA, biome::JUNGLE) => 0.95,
        (CASSAVA, biome::GRASSLAND) => 0.5,
        (CASSAVA, biome::STEPPE) => 0.4,
        (CASSAVA, biome::DESERT) => 0.35,
        (CASSAVA, biome::FOREST) => 0.3,
        _ => 0.0,
    };
    // Warm-weather crops fail far from the equator.
    if matches!(crop, RICE | MAIZE | CASSAVA) {
        base * (1.0 - 0.8 * (lat - 0.35).max(0.0)).max(0.1)
    } else {
        base
    }
}

/// How much cold hurts the harvest, 0 to 1.
fn cold_of(b: u8) -> f64 {
    match b {
        biome::TUNDRA | biome::SNOW => 1.0,
        biome::MOUNTAIN => 0.7,
        biome::FOREST => 0.2,
        _ => 0.0,
    }
}

/// People a famine takes this year from a region with `people` on land that
/// feeds `capacity`. A base rate falls on everyone, and a share of the excess
/// grows with the excess, so a grossly crowded region starves far harder than
/// one just over.
fn famine_deaths(people: f64, capacity: f64, stress: f64) -> f64 {
    if people <= capacity || capacity <= 0.0 {
        return 0.0;
    }
    let excess = people - capacity;
    let ratio = excess / capacity;
    let base = 0.001 * people;
    let share = 0.015 + 0.04 * ratio;
    ((base + share * excess) * (1.0 + 0.25 * stress)).min(people * 0.5)
}

/// How famine stress changes in a year. It builds while a land is over capacity,
/// faster the further over, and fades slowly once the land is fed again.
fn next_famine_stress(stress: f64, ratio: f64) -> f64 {
    if ratio > 0.0 {
        (stress + 0.3 * ratio.min(1.0)).min(FAMINE_CAP)
    } else {
        (stress - FAMINE_RECOVERY).max(0.0)
    }
}

/// "about 3 thousand" for a toll.
fn toll(people: f64) -> String {
    if people >= 10_000.0 {
        format!("about {} thousand", (people / 1_000.0).round())
    } else if people >= 1_000.0 {
        format!("about {} thousand", (people / 1_000.0).round().max(1.0))
    } else {
        format!("about {}", ((people / 50.0).round() * 50.0).max(50.0))
    }
}

impl History {
    /// Runs once, when the world is made. Needs the economy's goods.
    pub fn begin_livelihood(&mut self) {
        let slots = self.owner.len();
        let hilly = self.hilly_regions();
        let mut fits = vec![[0.0; CROPS]; slots];
        let mut lands = 0usize;
        for r in 1..slots {
            let land = &self.world.regions[r];
            lands = lands.max(usize::from(land.landmass) + 1);
            let lat = latitude(f64::from(land.y));
            for (crop, slot) in fits[r].iter_mut().enumerate() {
                *slot = fit(crop, land.biome, land.river, land.coast, lat);
            }
        }
        // Each crop began on the land that suits it best; every land has at least its own best.
        let mut totals = vec![[0.0; CROPS]; lands];
        for r in 1..slots {
            let land = usize::from(self.world.regions[r].landmass);
            for crop in 0..CROPS {
                totals[land][crop] += fits[r][crop];
            }
        }
        let mut learned = vec![[i32::MAX; CROPS]; lands];
        for crop in 0..CROPS {
            let mut best: Option<(f64, usize)> = None;
            for (land, total) in totals.iter().enumerate() {
                let score = total[crop] * self.dice.livelihood.range(0.7, 1.3);
                if best.is_none_or(|(most, _)| score > most) {
                    best = Some((score, land));
                }
            }
            if let Some((_, land)) = best {
                learned[land][crop] = i32::MIN;
            }
        }
        for (land, total) in totals.iter().enumerate() {
            if total[0] <= 0.0 && total[1] <= 0.0 {
                continue;
            }
            let mut top = 0;
            for crop in 1..CROPS {
                if total[crop] > total[top] {
                    top = crop;
                }
            }
            learned[land][top] = i32::MIN;
        }
        let mut sites = Vec::new();
        let mut mine = vec![0u8; slots];
        let mut ore = vec![0.0; slots];
        for r in 1..slots {
            for (index, &(good, ..)) in MINES.iter().enumerate() {
                if self.holds(r as u16, good) {
                    mine[r] = index as u8 + 1;
                    ore[r] = 1.0;
                    sites.push(r as u16);
                    break;
                }
            }
        }
        let mut river_pairs = Vec::new();
        for r in 1..slots {
            if !self.world.regions[r].river {
                continue;
            }
            for &n in &self.world.regions[r].neighbors {
                if usize::from(n) > r && self.world.regions[n as usize].river {
                    river_pairs.push((r as u16, n));
                }
            }
        }
        let woody = |h: &History, r: usize| {
            matches!(h.world.regions[r].biome, biome::FOREST | biome::JUNGLE)
                || h.holds(r as u16, Good::Timber)
        };
        let wood: Vec<f64> = (0..slots)
            .map(|r| if r != 0 && woody(self, r) { 1.0 } else { -1.0 })
            .collect();
        let fish: Vec<f64> = (0..slots).map(|_| 1.0).collect();
        let s = &mut self.livelihood;
        s.works = vec![0; slots];
        s.mine = mine;
        s.ore = ore;
        s.grain = vec![0.0; slots];
        s.wood = wood;
        s.fish = fish;
        s.exposure = vec![0; slots];
        s.was_sick = vec![false; slots];
        s.scar = vec![1.0; slots];
        s.scar_until = vec![i32::MIN; slots];
        s.gate_until = vec![i32::MIN; slots];
        s.famine = vec![0.0; slots];
        s.relief = vec![1.0; slots];
        s.shield = vec![1.0; slots];
        s.farm = vec![1.0; slots];
        s.thirst = vec![false; slots];
        s.hilly = hilly;
        s.fit = fits;
        s.ramp = vec![[0.0; CROPS]; lands];
        s.learned = learned;
        s.sites = sites;
        s.river_pairs = river_pairs;
        s.next_crisis = 0;
        s.crisis_until = i32::MIN;
        self.grow_crops();
    }

    /// Writes an event with one of several wordings, skipping any that run too long.
    fn report_living(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        texts: &[String],
    ) -> Option<u32> {
        let start = self.dice.livelihood.below(texts.len() as u32) as usize;
        let text = (0..texts.len())
            .map(|i| &texts[(start + i) % texts.len()])
            .find(|text| text.chars().count() <= 120)?
            .clone();
        Some(self.log(kind, civs, region, major, text))
    }

    /// Like `report_living`, with the earlier event behind the story and a few words on why.
    #[allow(clippy::too_many_arguments)]
    fn report_why(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        texts: &[String],
        cause: u32,
        why: &str,
    ) -> Option<u32> {
        let event = self.report_living(kind, civs, region, major, texts)?;
        self.set_why(event, cause, why);
        Some(event)
    }

    /// Counts one more civ with this story. Returns whether it is the world's first, and
    /// whether it is still fresh enough for the log: the first few are news, the rest are not.
    fn news(&mut self, story: usize) -> (bool, bool) {
        let count = &mut self.livelihood.counts[story];
        *count = count.saturating_add(1);
        (*count == 1, *count <= 3)
    }

    /// True, and starts the wait, if this civ has not told this kind of story for `years`.
    fn cooled(&mut self, civ: u16, kind: usize, years: i32) -> bool {
        let year = self.year;
        let last = &mut self.livelihood.books[civ as usize].cool[kind];
        if year.saturating_sub(*last) < years {
            return false;
        }
        *last = year;
        true
    }

    fn books(&self, civ: u16) -> Option<&Books> {
        self.livelihood.books.get(civ as usize)
    }

    fn civ_name(&self, civ: u16) -> String {
        self.civ(civ).name.clone()
    }

    fn land_index(&self, region: usize) -> usize {
        usize::from(self.world.regions[region].landmass)
    }

    /// Runs every year, after trade and before power.
    pub fn earn_a_living(&mut self) {
        self.livelihood
            .books
            .resize(self.civs.len(), Books::default());
        self.grow_crops();
        self.work_mines();
        self.tend_regions();
        self.starve_the_crowded();
        for id in self.realms() {
            self.mind_civ(id);
        }
        if self.year.rem_euclid(5) == 0 {
            self.survey_civs();
        }
        self.spread_crops();
        self.watch_rivers();
        self.quarrel_over_pasture();
        self.cross_from_herds();
        self.run_energy_crisis();
    }

    // ---- Mines and energy ----

    fn work_mines(&mut self) {
        for b in &mut self.livelihood.books {
            b.rent = 0.0;
            b.oil = 0.0;
            b.coal = 0.0;
            b.gold = 0.0;
        }
        for index in 0..self.livelihood.sites.len() {
            let r = self.livelihood.sites[index];
            let slot = r as usize;
            let owner = self.owner[slot];
            let works = self.livelihood.works[slot];
            if owner == 0 || works & SPENT != 0 {
                continue;
            }
            let (good, know, life, worth, name) = MINES[self.livelihood.mine[slot] as usize - 1];
            let k = self.civs[owner as usize].knowledge;
            if k < know {
                continue;
            }
            if works & MINE == 0 {
                if self.people[slot] >= 40.0 && self.dice.livelihood.chance(0.04) {
                    self.open_mine(r, owner, good, name);
                }
                continue;
            }
            let pace = 1.0 + 0.25 * (k - know).clamp(0.0, 4.0);
            self.livelihood.ore[slot] -= pace / life;
            let b = &mut self.livelihood.books[owner as usize];
            b.rent += worth;
            match good {
                Good::Oil => b.oil += worth,
                Good::Coal => b.coal += worth,
                Good::Gold => b.gold += worth,
                _ => {}
            }
            if self.livelihood.ore[slot] <= 0.0 {
                self.exhaust_mine(r, owner, good, name);
            } else if good == Good::Oil && k >= 4.5 {
                self.maybe_spill(r, owner);
            }
        }
    }

    fn open_mine(&mut self, r: u16, owner: u16, good: Good, name: &str) {
        let slot = r as usize;
        self.livelihood.works[slot] |= MINE;
        self.livelihood.ore[slot] = self.dice.livelihood.range(0.6, 1.0);
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        if good == Good::Gold {
            self.gold_rush(r, owner, &civ, &place);
        } else if matches!(good, Good::Copper | Good::Iron) && self.dice.livelihood.chance(0.1) {
            let texts = [
                format!("Miners of *{civ}* sank the first {name} pits at {place}."),
                format!("A {name} mine opened at {place}, and *{civ}* had ore to work."),
                format!("Smiths in *{civ}* got their {name} from new pits at {place}."),
            ];
            self.report_why(
                event::ECONOMY,
                &[owner],
                r,
                false,
                &texts,
                0,
                "new ore found in the hills",
            );
        }
    }

    /// Gold draws people. Where nobody lives yet, a town is born.
    fn gold_rush(&mut self, r: u16, owner: u16, civ: &str, place: &str) {
        let slot = r as usize;
        let mut town = None;
        if self.settled[slot] == 0 {
            town = self.found_settlement(owner, r, size::VILLAGE, place.to_owned());
        }
        let mut drawn = 0.0;
        for n in self.world.regions[slot].neighbors.clone() {
            if self.owner[n as usize] == owner {
                let leave = self.people[n as usize] * 0.05;
                self.people[n as usize] -= leave;
                drawn += leave;
            }
        }
        self.people[slot] += drawn;
        if town.is_some() {
            self.livelihood.works[slot] |= BOOMTOWN;
            let texts = [
                format!(
                    "Gold was struck at {place}, and the boomtown of *{place}* rose in *{civ}*."
                ),
                format!("A gold rush filled the hills at {place}. *{civ}* gained a new town."),
                format!(
                    "Diggers from all over *{civ}* swarmed to {place}, and tents became a town."
                ),
            ];
            self.report_why(
                event::ECONOMY,
                &[owner],
                r,
                false,
                &texts,
                0,
                "gold found in the hills",
            );
        }
    }

    fn exhaust_mine(&mut self, r: u16, owner: u16, good: Good, name: &str) {
        let slot = r as usize;
        self.livelihood.works[slot] = (self.livelihood.works[slot] & !MINE) | SPENT;
        self.livelihood.ore[slot] = 0.0;
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let town = self.settled[slot];
        let boom = self.livelihood.works[slot] & BOOMTOWN != 0;
        if boom && town != 0 && self.civ(owner).capital != town {
            let town_name = self.settlements[town as usize].name.clone();
            self.end_settlement(town);
            self.people[slot] *= 0.4;
            let texts = [
                format!("The gold gave out, and *{town_name}* in *{civ}* became a ghost town."),
                format!(
                    "Miners left *{town_name}* once the gold ran dry, and *{civ}* lost a town."
                ),
                format!("Nothing was left to dig at {place}. *{town_name}* stood empty."),
            ];
            self.report_why(
                event::ECONOMY,
                &[owner],
                r,
                false,
                &texts,
                0,
                "the gold gave out",
            );
            return;
        }
        if matches!(good, Good::Gold | Good::Coal | Good::Oil) && self.settled[slot] != 0 {
            self.livelihood.scar[slot] = 0.9;
            self.livelihood.scar_until[slot] = self.year + 25;
        }
        let chance = match good {
            Good::Copper | Good::Iron => 0.15,
            Good::Gold => 0.25,
            _ => 0.5,
        };
        if !self.dice.livelihood.chance(chance) {
            return;
        }
        let texts = [
            format!("The {name} at {place} ran out, and *{civ}* had to look elsewhere."),
            format!("Miners at {place} struck bare rock. The {name} was gone."),
            format!("The last {name} of {place} was dug, and its mines fell silent in *{civ}*."),
        ];
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            false,
            &texts,
            0,
            "the seam was worked out",
        );
    }

    fn maybe_spill(&mut self, r: u16, owner: u16) {
        let slot = r as usize;
        if !self.world.regions[slot].coast || !self.dice.livelihood.chance(0.006) {
            return;
        }
        self.livelihood.fish[slot] *= 0.4;
        self.livelihood.scar[slot] = 0.96;
        self.livelihood.scar_until[slot] = self.year + 10;
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let texts = [
            format!(
                "An oil spill blackened the coast at {place}, and fishers of *{civ}* lost the catch."
            ),
            format!("Crude oil fouled the shore at {place}. *{civ}* closed its fishing grounds."),
            format!("A burst well off {place} killed the fish and birds, and *{civ}* paid for it."),
        ];
        self.report_why(
            event::DISASTER,
            &[owner],
            r,
            false,
            &texts,
            0,
            "a burst well on the coast",
        );
    }

    /// The world's oil shocks: importers pay, exporters gain.
    fn run_energy_crisis(&mut self) {
        if self.furthest < age::MODERN {
            return;
        }
        if self.livelihood.next_crisis == 0 {
            self.livelihood.next_crisis = self.year + self.dice.livelihood.between(5, 30);
        }
        if self.year < self.livelihood.next_crisis {
            return;
        }
        let exporters: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&id| self.livelihood.books[id as usize].oil > 0.0)
            .collect();
        let mut importers: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&id| {
                self.civ(id).age >= age::MODERN && self.livelihood.books[id as usize].oil == 0.0
            })
            .collect();
        if exporters.is_empty() || importers.is_empty() {
            self.livelihood.next_crisis += 10;
            return;
        }
        let lasts = self.dice.livelihood.between(3, 5);
        self.livelihood.crisis_until = self.year + lasts;
        self.livelihood.next_crisis = self.year + self.dice.livelihood.between(60, 130);
        importers.sort_by(|&a, &b| {
            self.civ(b)
                .wealth
                .total_cmp(&self.civ(a).wealth)
                .then(a.cmp(&b))
        });
        let seller = exporters[0];
        let (a, b) = (importers[0], importers.get(1).copied());
        let (seller_name, a_name) = (self.civ_name(seller), self.civ_name(a));
        let (first, _) = self.news(STORY_CRISIS);
        let texts = match b {
            Some(b) => {
                let b_name = self.civ_name(b);
                vec![
                    format!(
                        "*{seller_name}* cut its oil, and *{a_name}* and *{b_name}* queued at empty pumps."
                    ),
                    format!(
                        "Blackouts rolled through *{a_name}* and *{b_name}* as oil from *{seller_name}* stopped."
                    ),
                    format!(
                        "An oil embargo by *{seller_name}* choked the factories of *{a_name}* and *{b_name}*."
                    ),
                ]
            }
            None => vec![
                format!("*{seller_name}* cut its oil, and *{a_name}* queued at empty pumps."),
                format!("Blackouts rolled through *{a_name}* as oil from *{seller_name}* stopped."),
            ],
        };
        let mut named = vec![seller, a];
        named.extend(b);
        let home = self.civ(a).home;
        if let Some(id) = self.report_why(
            event::ECONOMY,
            &named,
            home,
            first,
            &texts,
            0,
            "an oil seller turned off the flow",
        ) && first
        {
            self.mark_epoch(id);
        }
    }

    // ---- Crops ----

    /// How far each crop has spread through each land.
    fn grow_crops(&mut self) {
        let year = self.year;
        let s = &mut self.livelihood;
        for (land, years) in s.learned.iter().enumerate() {
            for (crop, &since) in years.iter().enumerate() {
                s.ramp[land][crop] = match since {
                    i32::MIN => 1.0,
                    i32::MAX => 0.0,
                    since => (f64::from(year - since) / ADOPTION).clamp(0.0, 1.0),
                };
            }
        }
    }

    /// Crops cross seas with trade partners and with colonies.
    fn spread_crops(&mut self) {
        let turn = self.year.rem_euclid(5);
        let pairs: Vec<(u16, u16)> = self
            .pacts
            .iter()
            .filter(|&(&(a, b), pact)| {
                pact.border > 0
                    && pact.status != status::WAR
                    && (i32::from(a) + i32::from(b)).rem_euclid(5) == turn
            })
            .map(|(&key, _)| key)
            .collect();
        for (a, b) in pairs {
            let (ca, cb) = (self.civ(a), self.civ(b));
            if ca.stage == stage::TRIBE || cb.stage == stage::TRIBE {
                continue;
            }
            let (la, lb) = (
                self.land_index(ca.home as usize),
                self.land_index(cb.home as usize),
            );
            if la != lb && self.dice.livelihood.chance(0.04) {
                let (from, to, civ, giver) = if self.dice.livelihood.chance(0.5) {
                    (la, lb, b, a)
                } else {
                    (lb, la, a, b)
                };
                self.carry_crop(from, to, civ, giver);
            }
        }
        if turn != 2 {
            return;
        }
        for r in 1..self.owner.len() {
            let owner = self.owner[r];
            if owner == 0 {
                continue;
            }
            let civ = self.civ(owner);
            if civ.stage == stage::TRIBE || civ.knowledge < 2.8 {
                continue;
            }
            let (here, home) = (self.land_index(r), self.land_index(civ.home as usize));
            if here != home && self.dice.livelihood.chance(0.02) {
                let (from, to) = if self.dice.livelihood.chance(0.5) {
                    (here, home)
                } else {
                    (home, here)
                };
                self.carry_crop(from, to, owner, owner);
            }
        }
    }

    /// Moves one crop that `from` has and `to` lacks. `civ` receives it, `giver` is where it came from.
    fn carry_crop(&mut self, from: usize, to: usize, civ: u16, giver: u16) {
        let s = &self.livelihood;
        let missing: Vec<usize> = (0..CROPS)
            .filter(|&c| s.learned[to][c] == i32::MAX && s.ramp[from][c] >= 0.5)
            .collect();
        if missing.is_empty() {
            return;
        }
        let crop = *self.dice.livelihood.pick(&missing);
        self.livelihood.learned[to][crop] = self.year;
        let first = !self.livelihood.crossed && civ != giver;
        self.livelihood.crossed |= first;
        let (name, home) = (self.civ_name(civ), self.civ(civ).home);
        let plant = CROP_NAMES[crop];
        let mut texts = if civ == giver {
            vec![
                format!("Colonists brought {plant} home to *{name}*, and its fields took to it."),
                format!(
                    "Ships of *{name}* carried {plant} across the sea, and new harvests followed."
                ),
                format!("*{name}* learned to grow {plant} from its overseas settlers."),
            ]
        } else {
            let other = self.civ_name(giver);
            vec![
                format!("*{name}* took {plant} home from *{other}*, and its farmers planted it."),
                format!("Traders carried {plant} from *{other}* to *{name}* across the water."),
                format!(
                    "{} from *{other}* took root in the fields of *{name}*.",
                    capital(plant)
                ),
            ]
        };
        if crop == POTATO {
            texts.push(format!(
                "Potatoes reached *{name}*, and cold hills that bore little began to feed families."
            ));
        }
        if !first && !self.dice.livelihood.chance(0.6) {
            return;
        }
        let named = if civ == giver {
            vec![civ]
        } else {
            vec![civ, giver]
        };
        if let Some(id) = self.report_why(
            event::EXPLORATION,
            &named,
            home,
            first,
            &texts,
            0,
            if civ == giver {
                "settlers overseas sent the crop home"
            } else {
                "a new crop passed between neighbors"
            },
        ) && first
        {
            self.mark_epoch(id);
        }
    }

    // ---- The land, year by year ----

    fn tend_regions(&mut self) {
        let turn = self.year.rem_euclid(5) as usize;
        for r in 1..self.owner.len() {
            let sick = self.has_state(r as u16, land_state::PLAGUE);
            if self.livelihood.was_sick[r] && !sick {
                let seen = &mut self.livelihood.exposure[r];
                *seen = seen.saturating_add(1);
            }
            self.livelihood.was_sick[r] = sick;
            if sick && self.owner[r] != 0 {
                let year = self.year;
                self.livelihood.books[self.owner[r] as usize].plague_seen = year;
            }
            self.use_wood(r);
            self.use_sea(r);
            self.keep_granary(r);
            self.shut_gates(r);
            if r % 5 == turn {
                self.raise_works(r);
            }
            self.livelihood.shield[r] = self.shield_of(r);
            self.livelihood.farm[r] = self.field_yield(r);
        }
    }

    /// Forests fall to charcoal, ships and houses, and grow back slowly.
    fn use_wood(&mut self, r: usize) {
        if self.livelihood.wood[r] < 0.0 {
            return;
        }
        let owner = self.owner[r];
        let k = self.knowledge[r];
        let wood = &mut self.livelihood.wood[r];
        if owner == 0 || k < 1.3 {
            *wood = (*wood + 0.0015).min(1.0);
            return;
        }
        let area = f64::from(self.world.regions[r].area.max(1));
        let crowd = (self.people[r] / (area * (3.0 + 6.0 * k))).min(1.0);
        let coal = self.livelihood.books[owner as usize].coal > 0.0;
        let cut = 0.0035 * crowd * (1.0 + 0.4 * (k - 1.3).min(2.5)) * if coal { 0.5 } else { 1.0 };
        *wood = (*wood - cut + 0.0012 * (1.0 - *wood)).clamp(0.0, 1.0);
    }

    /// Fishing grounds feed the coast, and trawlers can empty them.
    fn use_sea(&mut self, r: usize) {
        if !self.world.regions[r].coast {
            return;
        }
        let owner = self.owner[r];
        let k = if owner == 0 {
            0.0
        } else {
            self.civs[owner as usize].knowledge
        };
        let trawling = k >= 4.6 && self.livelihood.works[r] & FLEET != 0;
        let fish = &mut self.livelihood.fish[r];
        if trawling && k < 6.5 {
            let area = f64::from(self.world.regions[r].area.max(1));
            let crowd = (self.people[r] / (area * (3.0 + 6.0 * k))).min(1.0);
            *fish = (*fish - 0.012 * crowd).max(0.0);
        } else {
            *fish = (*fish + 0.006).min(1.0);
        }
        let fish = *fish;
        let works = self.livelihood.works[r];
        if fish < 0.25 && works & COLLAPSED == 0 && works & FLEET != 0 {
            self.livelihood.works[r] |= COLLAPSED;
            self.livelihood.scar[r] = self.livelihood.scar[r].min(0.93);
            self.livelihood.scar_until[r] = self.year + 20;
            self.tell_collapse(r as u16, owner);
        } else if fish > 0.7 {
            self.livelihood.works[r] &= !COLLAPSED;
        }
    }

    fn tell_collapse(&mut self, r: u16, owner: u16) {
        if owner == 0 || !self.cooled(owner, COOL_FISH, 60) {
            return;
        }
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let texts = [
            format!("Trawlers emptied the sea off {place}, and the fishery of *{civ}* collapsed."),
            format!("The great catch off {place} failed. Overfishing ruined the boats of *{civ}*."),
            format!("Nets came up empty off {place}, and fishing towns in *{civ}* went hungry."),
        ];
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            false,
            &texts,
            0,
            "too many boats for too few fish",
        );
    }

    /// Stored grain carries a town through drought and blight.
    fn keep_granary(&mut self, r: usize) {
        if self.livelihood.works[r] & GRANARY == 0 {
            return;
        }
        let owner = self.owner[r];
        let stock = self.livelihood.grain[r];
        let thin = self.year < self.livelihood.scar_until[r] && self.livelihood.scar[r] < 0.9;
        if (self.drought[r] >= 2 || thin) && stock >= 0.1 {
            let used = stock.min(1.0);
            self.livelihood.grain[r] = stock - used;
            self.livelihood.relief[r] = 1.0 + 0.55 * used;
            if self.drought[r] >= 4 && stock >= 2.0 && owner != 0 && self.settled[r] != 0 {
                self.tell_granary(r as u16, owner);
            }
        } else {
            self.livelihood.relief[r] = 1.0;
            self.livelihood.grain[r] = (stock + 0.3).min(5.0);
        }
    }

    fn tell_granary(&mut self, r: u16, owner: u16) {
        // A saved city is news, but not every dry spell.
        if !self.cooled(owner, COOL_GRANARY, 150) || !self.dice.livelihood.chance(0.3) {
            return;
        }
        let civ = self.civ_name(owner);
        let town = self.settlements[self.settled[r as usize] as usize]
            .name
            .clone();
        let texts = [
            format!("Granaries of *{town}* fed its people through the drought in *{civ}*."),
            format!("Grain stored in *{town}* saved the city when the rains failed."),
            format!("The drought hurt *{civ}*, but the full granaries of *{town}* held."),
        ];
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            false,
            &texts,
            0,
            "grain stored against a drought",
        );
    }

    /// Walled towns shut their gates while plague rages next door.
    fn shut_gates(&mut self, r: usize) {
        let town = self.settled[r];
        let owner = self.owner[r];
        if town == 0 || owner == 0 || self.settlements[town as usize].size < size::WALLED_TOWN {
            return;
        }
        let civ = self.civ(owner);
        if !(1.0..4.8).contains(&civ.knowledge)
            || self
                .year
                .saturating_sub(self.livelihood.books[owner as usize].plague_seen)
                > 80
        {
            return;
        }
        let near = self.world.regions[r]
            .neighbors
            .iter()
            .any(|&n| self.has_state(n, land_state::PLAGUE));
        if !near || self.has_state(r as u16, land_state::PLAGUE) {
            return;
        }
        let was_open = self.livelihood.gate_until[r] <= self.year;
        self.livelihood.gate_until[r] = self.year + 3;
        if was_open && self.livelihood.works[r] & GATED == 0 && self.cooled(owner, COOL_GATES, 60) {
            self.livelihood.works[r] |= GATED;
            let (civ, town) = (
                self.civ_name(owner),
                self.settlements[town as usize].name.clone(),
            );
            let texts = [
                format!("*{town}* shut its gates against the plague, and *{civ}* let no one in."),
                format!(
                    "The gates of *{town}* were barred. Travelers from the sick lands were turned away."
                ),
                format!("*{civ}* closed *{town}* to all outsiders until the sickness passed."),
            ];
            self.report_why(
                event::DISASTER,
                &[owner],
                r as u16,
                false,
                &texts,
                0,
                "plague in the lands nearby",
            );
        }
    }

    /// Odds a plague finds this region, 1 for none of the below.
    fn shield_of(&self, r: usize) -> f64 {
        let s = &self.livelihood;
        let mut shield = 1.0;
        if s.gate_until[r] > self.year {
            shield *= 0.35;
        }
        let owner = self.owner[r] as usize;
        if owner != 0 {
            let b = &s.books[owner];
            if b.lore & QUARANTINE != 0 && self.world.regions[r].coast {
                shield *= 0.65;
            }
            shield *= 1.0 - 0.3 * b.coverage;
        }
        shield
    }

    /// Plague spread is multiplied by this in `disasters.rs`.
    pub fn livelihood_shield(&self, region: u16) -> f64 {
        self.livelihood
            .shield
            .get(region as usize)
            .copied()
            .unwrap_or(1.0)
    }

    /// How well the sick are cared for: below 1 means fewer die. Used in `disasters.rs`.
    pub fn livelihood_mercy(&self, region: u16) -> f64 {
        let slot = region as usize;
        let Some(&seen) = self.livelihood.exposure.get(slot) else {
            return 1.0;
        };
        // Soil that never met a sickness is unready. Generations of it teach the body.
        let mut mercy = match seen {
            0 => 1.2,
            1 => 1.0,
            2 => 0.9,
            _ => 0.8,
        };
        if self.livelihood.works[slot] & HOSPITAL != 0 {
            mercy *= 0.85;
        }
        if let Some(b) = self.books(self.owner[slot]) {
            mercy *= 1.0 - 0.35 * medicine(b);
        }
        mercy
    }

    // ---- Building ----

    /// A fifth of the regions each year may get a mill, a field work, a granary or a fleet.
    fn raise_works(&mut self, r: usize) {
        let owner = self.owner[r];
        if owner == 0 || self.people[r] < 80.0 {
            return;
        }
        let (k, civ_k) = (self.knowledge[r], self.civs[owner as usize].knowledge);
        let land = &self.world.regions[r];
        let (b, river, coast) = (land.biome, land.river, land.coast);
        let lat = latitude(f64::from(land.y));
        let area = f64::from(land.area.max(1));
        let crowd = self.people[r] / (area * (3.0 + 6.0 * k));
        let works = self.livelihood.works[r];
        let town = self.settled[r];
        let scale = if town == 0 {
            0
        } else {
            self.settlements[town as usize].size
        };
        if works & METHODS == 0 && crowd > 0.3 && self.dice.livelihood.chance(0.04) {
            let near_river = land
                .neighbors
                .iter()
                .any(|&n| self.world.regions[n as usize].river);
            let rice = self.livelihood.ramp[self.land_index(r)][RICE] >= 0.5;
            let method =
                if k >= 0.45 && matches!(b, biome::DESERT | biome::STEPPE) && (river || near_river)
                {
                    CANAL
                } else if k >= 0.8
                    && matches!(b, biome::JUNGLE | biome::GRASSLAND)
                    && (river || coast)
                    && lat < 0.45
                    && rice
                {
                    PADDY
                } else if k >= 1.0
                    && (self.livelihood.hilly[r] || b == biome::MOUNTAIN)
                    && b != biome::DESERT
                {
                    TERRACE
                } else {
                    0
                };
            if method != 0 {
                self.livelihood.works[r] |= method;
                let told = match method {
                    CANAL => TOLD_CANAL,
                    PADDY => TOLD_PADDY,
                    _ => TOLD_TERRACE,
                };
                let b = &mut self.livelihood.books[owner as usize];
                if b.told & told == 0 {
                    b.told |= told;
                    self.tell_method(r as u16, owner, method);
                }
            }
        }
        if works & CANAL != 0
            && (self.ruin[r] > 0.35 || self.civs[owner as usize].stability < 0.25)
            && self.dice.livelihood.chance(0.1)
        {
            self.livelihood.works[r] &= !CANAL;
            self.tell_silting(r as u16, owner);
        }
        if works & GRANARY == 0
            && k >= 0.8
            && scale >= size::VILLAGE
            && self.dice.livelihood.chance(0.05)
        {
            self.livelihood.works[r] |= GRANARY;
        }
        if works & MILL == 0
            && river
            && (1.8..5.5).contains(&k)
            && scale >= size::VILLAGE
            && self.dice.livelihood.chance(0.03)
        {
            self.livelihood.works[r] |= MILL;
            self.tell_mill(r as u16, owner);
        }
        if works & FLEET == 0
            && coast
            && k >= 1.3
            && scale >= size::VILLAGE
            && self.dice.livelihood.chance(0.03)
        {
            self.livelihood.works[r] |= FLEET;
            self.tell_fleet(r as u16, owner);
        }
        let lore = self.livelihood.books[owner as usize].lore;
        if works & HOSPITAL == 0
            && lore & HOSPITALS != 0
            && scale >= size::TOWN
            && self.dice.livelihood.chance(0.04)
        {
            self.livelihood.works[r] |= HOSPITAL;
        }
        if works & DAM == 0
            && river
            && civ_k >= 5.15
            && scale >= size::TOWN
            && self.dice.livelihood.chance(0.02)
        {
            self.livelihood.works[r] |= DAM;
            self.tell_dam(r as u16, owner);
        }
    }

    fn tell_method(&mut self, r: u16, owner: u16, method: u16) {
        if !self.dice.livelihood.chance(0.15) {
            return;
        }
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let texts: [String; 3] = match method {
            CANAL => [
                format!(
                    "*{civ}* dug canals from the river at {place}, and dry fields turned green."
                ),
                format!("Irrigation ditches brought river water to {place} in *{civ}*."),
                format!(
                    "Farmers at {place} led the river into their fields, and *{civ}* ate better."
                ),
            ],
            PADDY => [
                format!("Rice paddies flooded the lowlands of {place} in *{civ}*."),
                format!("Farmers of *{civ}* planted rice in wet paddies at {place}."),
                format!("Flooded paddies at {place} fed many more mouths in *{civ}*."),
            ],
            _ => [
                format!("Farmers of *{civ}* cut terraces into the hills of {place}."),
                format!(
                    "Stone terraces climbed the slopes at {place}, and *{civ}* grew crops on them."
                ),
                format!("Steep hills at {place} became stairs of fields in *{civ}*."),
            ],
        };
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            false,
            &texts,
            0,
            "more land to feed more mouths",
        );
    }

    fn tell_silting(&mut self, r: u16, owner: u16) {
        if !self.cooled(owner, COOL_CANAL, 60) || !self.dice.livelihood.chance(0.5) {
            return;
        }
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let texts = [
            format!("The canals at {place} silted up, and *{civ}* could not pay to clear them."),
            format!("Nobody kept the ditches at {place}. Its fields in *{civ}* went dry."),
            format!("Unrest left the canals of {place} to choke with silt in *{civ}*."),
        ];
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            false,
            &texts,
            0,
            "no money or peace to keep the canals",
        );
    }

    fn tell_mill(&mut self, r: u16, owner: u16) {
        if !self.dice.livelihood.chance(0.08) {
            return;
        }
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let texts = [
            format!(
                "Watermills turned on the river at {place}, and *{civ}* ground its grain faster."
            ),
            format!("A mill wheel was set in the stream at {place} in *{civ}*."),
            format!("Millers of *{civ}* harnessed the river at {place}."),
        ];
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            false,
            &texts,
            0,
            "a stream strong enough to turn a wheel",
        );
    }

    fn tell_fleet(&mut self, r: u16, owner: u16) {
        if !self.dice.livelihood.chance(0.06) {
            return;
        }
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let texts = [
            format!("A fishing fleet sailed from {place}, and *{civ}* had fish to spare."),
            format!("Boats of {place} fished far from shore, and *{civ}* grew."),
            format!("Fishers of *{civ}* built a fleet at {place} and filled the markets."),
        ];
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            false,
            &texts,
            0,
            "rich waters close to a good harbor",
        );
    }

    fn tell_dam(&mut self, r: u16, owner: u16) {
        let civ = self.civ_name(owner);
        let place = self.region_name(r).to_owned();
        let (first, news) = self.news(STORY_DAM);
        if !news && !self.dice.livelihood.chance(0.1) {
            return;
        }
        let texts = [
            format!("A great dam rose on the river at {place}, and its power lit *{civ}*."),
            format!("*{civ}* dammed the river at {place} and built a power station."),
            format!("The river at {place} was dammed, and turbines hummed for *{civ}*."),
        ];
        self.report_why(
            event::ECONOMY,
            &[owner],
            r,
            first,
            &texts,
            0,
            "a river strong enough for turbines",
        );
    }

    // ---- What a region yields ----

    /// Food multiplier from crops, field works, the sea, stores and medicine.
    fn field_yield(&self, r: usize) -> f64 {
        let s = &self.livelihood;
        let (k, works) = (self.knowledge[r], s.works[r]);
        let land = &self.world.regions[r];
        let b = land.biome;
        let mut food = 1.0;
        if k >= 0.3 {
            let ramp = &s.ramp[usize::from(land.landmass)];
            let best = (0..CROPS)
                .map(|c| s.fit[r][c] * ramp[c])
                .fold(0.0, f64::max);
            food *= 0.90 + (0.16 + 0.14 * cold_of(b)) * best;
        }
        if works & TERRACE != 0 {
            food *= 1.07;
        }
        if works & CANAL != 0 {
            food *= if matches!(b, biome::DESERT | biome::STEPPE) {
                1.12
            } else {
                1.06
            };
        }
        if works & PADDY != 0 {
            food *= 1.07;
        }
        if works & MILL != 0 {
            food *= 1.03;
        }
        if works & FLEET != 0 && land.coast {
            let gift = if self.holds(r as u16, Good::Fish) {
                0.06
            } else {
                0.0
            };
            food *= 1.0 + 0.05 * s.fish[r] + gift;
        }
        if self.year < s.scar_until[r] {
            food *= s.scar[r];
        }
        if s.famine[r] > 0.0 {
            // A starving country has fewer hands and less seed, so its fields come back slowly.
            food *= 1.0 - 0.08 * s.famine[r].min(FAMINE_CAP);
        }
        if s.thirst[r] {
            food *= 0.94;
        }
        food *= s.relief[r];
        let owner = self.owner[r] as usize;
        if owner != 0 {
            let book = &s.books[owner];
            food *= grain_lore(book.lore, b);
            food *= 1.0 + 0.03 * medicine(book);
            if book.lore & AGED != 0 {
                food *= 0.94;
            }
        }
        food
    }

    pub fn livelihood_food(&self, region: u16) -> f64 {
        self.livelihood
            .farm
            .get(region as usize)
            .copied()
            .unwrap_or(1.0)
    }

    // ---- Each realm ----

    fn mind_civ(&mut self, id: u16) {
        self.learn_lore(id);
        self.keep_health(id);
        if self.year.rem_euclid(2) == 0 {
            self.feel_hunger(id);
        }
        self.catch_curse(id);
        self.sail_hungry(id);
    }

    fn learn_lore(&mut self, id: u16) {
        let k = self.civ(id).knowledge;
        for (bit, know, chance, told) in LORE {
            let lore = self.livelihood.books[id as usize].lore;
            if lore & bit != 0 || k < know || !self.dice.livelihood.chance(chance) {
                continue;
            }
            self.livelihood.books[id as usize].lore |= bit;
            let (first, news) = self.news(bit.trailing_zeros() as usize);
            let told = news || self.dice.livelihood.chance(told * 0.06);
            if bit == HOSPITALS {
                self.found_hospital(id, first, told);
            } else if told {
                self.tell_lore(id, bit, first);
            }
        }
        let b = &self.livelihood.books[id as usize];
        if b.lore & SEWERS == 0 {
            let eager = b.lore & WATER_SEEN != 0 && k >= 4.3;
            let slow = k >= 5.0;
            if (eager && self.dice.livelihood.chance(0.06))
                || (slow && self.dice.livelihood.chance(0.02))
            {
                self.livelihood.books[id as usize].lore |= SEWERS;
                let (_, news) = self.news(SEWERS.trailing_zeros() as usize);
                if news {
                    self.tell_sewers(id);
                }
            }
        }
    }

    fn found_hospital(&mut self, id: u16, first: bool, told: bool) {
        let capital = self.civ(id).capital;
        if self.settlements[capital as usize].ended.is_some() {
            return;
        }
        let (region, town) = (
            self.settlements[capital as usize].region,
            self.settlements[capital as usize].name.clone(),
        );
        self.livelihood.works[region as usize] |= HOSPITAL;
        if !told {
            return;
        }
        let civ = self.civ_name(id);
        let texts = [
            format!("*{civ}* opened a hospital in *{town}*, where the sick were nursed together."),
            format!("The first hospital of *{civ}* took in the poor and the dying at *{town}*."),
            format!("A house of healing opened in *{town}*, and *{civ}* paid its physicians."),
        ];
        self.report_why(
            event::CULTURE,
            &[id],
            region,
            first,
            &texts,
            0,
            "the sick needed a place to be nursed",
        );
    }

    fn tell_lore(&mut self, id: u16, bit: u16, first: bool) {
        let civ = self.civ_name(id);
        let home = self.civ(id).home;
        let texts: Vec<String> = match bit {
            HERBS => vec![
                format!("Herbalists of *{civ}* learned which roots and leaves broke a fever."),
                format!("Healers in *{civ}* gathered herbs to bind wounds and ease the sick."),
                format!("Wise women of *{civ}* kept long lists of herbs that healed."),
            ],
            ROTATION => vec![
                format!(
                    "Farmers in *{civ}* rotated crops through three fields, and harvests grew."
                ),
                format!("*{civ}* left a third of its fields fallow each year and reaped more."),
                format!("Crop rotation spread through *{civ}*, and the soil stayed rich."),
            ],
            SURGERY => vec![
                format!("Surgeons in *{civ}* washed their tools, and far fewer patients died."),
                format!("Ether and clean blades made surgery safer in *{civ}*."),
                format!(
                    "Doctors of *{civ}* learned to keep wounds clean, and more survived the knife."
                ),
            ],
            VACCINES => vec![
                format!("A vaccination campaign reached the villages of *{civ}*."),
                format!("*{civ}* sent doctors to inoculate every child against smallpox."),
                format!("Children across *{civ}* lined up for the first vaccines."),
            ],
            FERTILIZER => vec![
                format!(
                    "Chemists in *{civ}* made fertilizer from air, and fields gave far more grain."
                ),
                format!(
                    "Factory fertilizer reached the farms of *{civ}*, and the harvests soared."
                ),
                format!("*{civ}* spread made fertilizer on its fields and fed far more people."),
            ],
            TRACTORS => vec![
                format!("Tractors replaced oxen in the fields of *{civ}*."),
                format!("Farmers in *{civ}* bought engines to plough in days what took weeks."),
                format!("The first tractors rolled through the wheat of *{civ}*."),
            ],
            _ => vec![
                format!("*{civ}* began to treat infections with antibiotics, and wards emptied."),
                format!("A drug from mold cured deadly infections in *{civ}*."),
                format!(
                    "Antibiotics reached the hospitals of *{civ}*, and fewer people died of wounds."
                ),
            ],
        };
        let kind = if matches!(bit, ROTATION | FERTILIZER | TRACTORS) {
            event::ECONOMY
        } else {
            event::DISCOVERY
        };
        let epoch = first && matches!(bit, VACCINES | FERTILIZER | ANTIBIOTICS);
        if let Some(event) = self.report_why(
            kind,
            &[id],
            home,
            first,
            &texts,
            0,
            "new knowledge from its scholars",
        ) && epoch
        {
            self.mark_epoch(event);
        }
    }

    fn tell_sewers(&mut self, id: u16) {
        let civ = self.civ_name(id);
        let home = self.civ(id).home;
        let seen = self.livelihood.books[id as usize].lore & WATER_SEEN != 0;
        let texts = if seen {
            vec![
                format!(
                    "After the cholera, *{civ}* laid sewers and piped clean water to its cities."
                ),
                format!(
                    "*{civ}* dug sewers under its streets, so filth no longer reached the wells."
                ),
                format!("Clean water pipes ended the cholera years in *{civ}*."),
            ]
        } else {
            vec![
                format!("*{civ}* laid sewers and water mains under its cities."),
                format!("Engineers in *{civ}* piped clean water to every street."),
            ]
        };
        self.report_why(
            event::CULTURE,
            &[id],
            home,
            false,
            &texts,
            0,
            "cholera in crowded cities",
        );
    }

    /// Vaccines spread, antibiotics wear out, and old societies stop having children.
    fn keep_health(&mut self, id: u16) {
        let (k, wealth, stability) = {
            let c = self.civ(id);
            (c.knowledge, c.wealth, c.stability)
        };
        let b = &mut self.livelihood.books[id as usize];
        if b.lore & VACCINES != 0 {
            let drive = if stability > 0.35 && wealth > 8.0 {
                0.02
            } else {
                -0.01
            };
            b.coverage = (b.coverage + drive).clamp(0.0, 0.95);
        }
        if b.lore & ANTIBIOTICS != 0 {
            let care = if k >= 7.0 { -0.002 } else { 0.0035 };
            b.resist = (b.resist + care).clamp(0.0, 0.9);
        }
        let (coverage, resist, told) = (b.coverage, b.resist, b.told);
        let aged = b.lore & AGED == 0 && k >= 6.2 && wealth > 200.0 && medicine(b) >= 0.7;
        if coverage >= 0.5 && told & TOLD_HALF == 0 {
            self.livelihood.books[id as usize].told |= TOLD_HALF;
            if self.news(STORY_COVERAGE).1 {
                self.tell_coverage(id);
            }
        }
        if resist >= 0.5 && told & TOLD_RESIST == 0 {
            self.livelihood.books[id as usize].told |= TOLD_RESIST;
            if self.news(STORY_RESIST).1 {
                self.tell_resistance(id);
            }
        }
        if aged {
            self.livelihood.books[id as usize].lore |= AGED;
            let (_, news) = self.news(AGED.trailing_zeros() as usize);
            if news {
                self.livelihood.books[id as usize].told |= TOLD_AGED;
                self.tell_aging(id);
            }
        }
        self.keep_quarantine(id);
    }

    fn tell_coverage(&mut self, id: u16) {
        let civ = self.civ_name(id);
        let home = self.civ(id).home;
        let texts = [
            format!("Half the children of *{civ}* had been vaccinated, and the old fevers faded."),
            format!("Vaccine drives in *{civ}* reached half its people. Outbreaks grew rare."),
        ];
        self.report_why(
            event::CULTURE,
            &[id],
            home,
            false,
            &texts,
            0,
            "years of vaccine drives",
        );
    }

    fn tell_resistance(&mut self, id: u16) {
        let civ = self.civ_name(id);
        let home = self.civ(id).home;
        let texts = [
            format!("Antibiotics began to fail in *{civ}*, as the germs learned to resist them."),
            format!("Doctors in *{civ}* warned that common infections no longer yielded to drugs."),
            format!("Overused antibiotics stopped working on the sick of *{civ}*."),
        ];
        self.report_why(
            event::DISCOVERY,
            &[id],
            home,
            false,
            &texts,
            0,
            "antibiotics given too freely",
        );
    }

    fn tell_aging(&mut self, id: u16) {
        let civ = self.civ_name(id);
        let home = self.civ(id).home;
        let texts = [
            format!(
                "*{civ}* grew old: fewer children were born, and pensions strained the treasury."
            ),
            format!("Schools closed across *{civ}* as its people lived long and had few children."),
            format!("The people of *{civ}* lived longer than ever, and the young were too few."),
        ];
        self.report_why(
            event::CULTURE,
            &[id],
            home,
            false,
            &texts,
            0,
            "long lives and few children",
        );
    }

    /// A realm that has seen plague learns to hold ships back at its ports.
    fn keep_quarantine(&mut self, id: u16) {
        let b = &self.livelihood.books[id as usize];
        let k = self.civ(id).knowledge;
        if b.lore & QUARANTINE != 0
            || k < 2.0
            || !b.coast
            || self.year.saturating_sub(b.plague_seen) > 100
        {
            return;
        }
        if !self.dice.livelihood.chance(0.03) {
            return;
        }
        self.livelihood.books[id as usize].lore |= QUARANTINE;
        // An island makes the best quarantine: a coast region on a small land.
        let mut island: Option<u16> = None;
        let mut sizes: BTreeMap<u16, u32> = BTreeMap::new();
        for land in self.world.regions.iter().skip(1) {
            *sizes.entry(land.landmass).or_default() += 1;
        }
        for r in self.regions_of(id) {
            let land = &self.world.regions[r as usize];
            if land.coast && sizes[&land.landmass] <= 4 {
                island = Some(r);
                break;
            }
        }
        if !self.news(STORY_QUARANTINE).1 {
            return;
        }
        let civ = self.civ_name(id);
        let texts = match island {
            Some(r) => {
                let place = self.region_name(r).to_owned();
                vec![
                    format!(
                        "*{civ}* held ships from sick ports for forty days on the isle of {place}."
                    ),
                    format!(
                        "Sailors from plague ports waited out a quarantine at {place} in *{civ}*."
                    ),
                    format!(
                        "*{civ}* made {place} a quarantine island, and let no ship land before its time."
                    ),
                ]
            }
            None => vec![
                format!("*{civ}* made ships wait forty days in harbor before they could unload."),
                format!(
                    "The harbor masters of *{civ}* began to quarantine ships from plague ports."
                ),
                format!("A quarantine law kept sick ships away from the docks of *{civ}*."),
            ],
        };
        let home = island.unwrap_or(self.civ(id).home);
        self.report_why(
            event::DISASTER,
            &[id],
            home,
            false,
            &texts,
            0,
            "sickness arriving on ships",
        );
    }

    /// Sailors die of bad food until someone learns to feed them.
    fn sail_hungry(&mut self, id: u16) {
        let b = &self.livelihood.books[id as usize];
        let k = self.civ(id).knowledge;
        if !(3.0..4.3).contains(&k) || !b.coast || b.lore & CITRUS != 0 {
            return;
        }
        let careful = if b.salted { 0.0015 } else { 0.003 };
        if b.lore & SCURVY_SEEN != 0 && k >= 3.6 && self.dice.livelihood.chance(0.05) {
            self.livelihood.books[id as usize].lore |= CITRUS;
            let civ = self.civ_name(id);
            let home = self.civ(id).home;
            let texts = [
                format!("*{civ}* put lemons and limes in its ships' stores, and the scurvy ended."),
                format!("Ship surgeons of *{civ}* cured scurvy with citrus juice."),
            ];
            self.report_why(
                event::DISCOVERY,
                &[id],
                home,
                false,
                &texts,
                0,
                "scurvy on the long voyages",
            );
        } else if self.dice.livelihood.chance(careful) {
            let year = self.year;
            let b = &mut self.livelihood.books[id as usize];
            b.scurvy_until = year + 5;
            b.lore |= SCURVY_SEEN;
            let civ = self.civ_name(id);
            let home = self.civ(id).home;
            let texts = [
                format!("Scurvy killed half the crews of *{civ}* on the long voyages."),
                format!(
                    "Sailors of *{civ}* rotted on sour biscuit, and the fleet came home half dead."
                ),
                format!("Bad food and scurvy crippled the ships of *{civ}*."),
            ];
            self.report_why(
                event::EXPLORATION,
                &[id],
                home,
                false,
                &texts,
                0,
                "months at sea without fresh food",
            );
        }
    }

    /// Crowded towns without sewers drink their own filth.
    fn keep_health_water(&mut self, id: u16) {
        let k = self.civ(id).knowledge;
        let b = &self.livelihood.books[id as usize];
        if b.lore & SEWERS != 0 || !(3.4..5.2).contains(&k) {
            return;
        }
        let mut worst: Option<(f64, u16)> = None;
        for town in self.settlements_of(id) {
            let s = &self.settlements[town as usize];
            if s.size < size::TOWN {
                continue;
            }
            let crowd = self.people[s.region as usize] / self.capacity(s.region);
            if crowd > 0.8 && worst.is_none_or(|(most, _)| crowd > most) {
                worst = Some((crowd, town));
            }
        }
        let Some((_, town)) = worst else { return };
        if !self.dice.livelihood.chance(0.08) {
            return;
        }
        let region = self.settlements[town as usize].region;
        let lost = self.people[region as usize] * self.dice.livelihood.range(0.02, 0.05);
        self.people[region as usize] -= lost;
        let year = self.year;
        let b = &mut self.livelihood.books[id as usize];
        b.sick_until = year + 3;
        b.lore |= WATER_SEEN;
        if !self.dice.livelihood.chance(0.4) {
            return;
        }
        let (civ, name) = (
            self.civ_name(id),
            self.settlements[town as usize].name.clone(),
        );
        let dead = toll(lost);
        let texts = [
            format!(
                "Cholera ran through the crowded streets of *{name}*, and {dead} died of foul water."
            ),
            format!("Filthy wells in *{name}* killed {dead}, and *{civ}* feared its own cities."),
            format!(
                "Sewage seeped into the water of *{name}*. {} died in *{civ}*.",
                capital(&dead)
            ),
        ];
        self.report_why(
            event::DISASTER,
            &[id],
            region,
            false,
            &texts,
            0,
            "bad water in crowded towns",
        );
    }

    /// Hunger kills where the land feeds fewer than live on it. The further over
    /// capacity, the faster it kills, and each hard year leaves the land slower to
    /// recover.
    fn starve_the_crowded(&mut self) {
        let mut worst: BTreeMap<u16, (u16, f64, f64)> = BTreeMap::new();
        for r in 1..self.owner.len() {
            let owner = self.owner[r];
            // Wandering tribes have their own ways of thinning out, in `live_as_tribes`.
            // Their land still heals from any famine it had.
            if owner == 0 || self.civ(owner).stage == stage::TRIBE {
                let stress = self.livelihood.famine[r];
                self.livelihood.famine[r] = next_famine_stress(stress, 0.0);
                continue;
            }
            let capacity = self.capacity(r as u16);
            let people = self.people[r];
            let stress = self.livelihood.famine[r];
            let lost = famine_deaths(people, capacity, stress);
            if lost <= 0.0 {
                self.livelihood.famine[r] = next_famine_stress(stress, 0.0);
                continue;
            }
            self.people[r] = (people - lost).max(0.0);
            let ratio = (people - capacity) / capacity;
            self.livelihood.famine[r] = next_famine_stress(stress, ratio);
            let entry = worst.entry(owner).or_insert((r as u16, lost, ratio));
            if lost > entry.1 {
                *entry = (r as u16, lost, ratio);
            }
        }
        let year = self.year;
        for (civ, (region, lost, ratio)) in worst {
            if ratio < 0.25
                || lost < 50.0
                || year < self.livelihood.books[civ as usize].starved_told
            {
                continue;
            }
            self.livelihood.books[civ as usize].starved_told = year + 40;
            self.tell_starvation(civ, region, lost);
        }
    }

    /// The story of a starving realm, with the dead counted.
    fn tell_starvation(&mut self, id: u16, region: u16, lost: f64) {
        let (civ, place) = (self.civ_name(id), self.region_name(region).to_owned());
        let dead = toll(lost);
        let texts = [
            format!("Famine in *{civ}*: the land around {place} fed no more, and {dead} starved."),
            format!("Too many mouths at {place}, and {dead} died of hunger in *{civ}*."),
            format!("The fields of {place} gave out, and {dead} starved in *{civ}*."),
            format!("Hunger took {dead} in *{civ}*, as {place} could feed no more."),
        ];
        self.report_living(event::COLLAPSE, &[id], region, false, &texts);
    }

    /// Hungry realms grow restless. Counted from how many people the land cannot feed.
    fn feel_hunger(&mut self, id: u16) {
        let (mut hungry, mut all) = (0.0, 0.0);
        for r in self.regions_of(id) {
            let people = self.people[r as usize];
            all += people;
            if people > 1.12 * self.capacity(r) {
                hungry += people;
            }
        }
        let share = if all > 0.0 { hungry / all } else { 0.0 };
        let year = self.year;
        let b = &mut self.livelihood.books[id as usize];
        b.hunger = b.hunger * 0.6 + share * 0.4;
        if b.hunger > 0.2 && year >= b.famine_until {
            b.famine_until = year + 40;
            if self.dice.livelihood.chance(0.5) {
                self.tell_famine(id);
            }
        }
    }

    fn tell_famine(&mut self, id: u16) {
        if !self.dice.livelihood.chance(0.5) {
            return;
        }
        let regions = self.regions_of(id);
        let dry = regions.iter().any(|&r| self.drought[r as usize] >= 2);
        let rot = regions.iter().any(|&r| {
            self.year < self.livelihood.scar_until[r as usize]
                && self.livelihood.scar[r as usize] <= 0.7
        });
        let (civ, home) = (self.civ_name(id), self.civ(id).home);
        let (why, cause) = if rot {
            ("a harvest lost to blight", 0)
        } else if dry {
            (
                "the rains failed",
                self.trace_of(trace::HUNGER, u32::from(id), 15),
            )
        } else {
            ("more mouths than the fields could feed", 0)
        };
        let texts = if rot {
            vec![
                format!("The crops rotted in the fields, and famine spread through *{civ}*."),
                format!("Blight left *{civ}* with empty granaries and hungry children."),
                format!("*{civ}* starved after the harvest failed to disease."),
            ]
        } else if dry {
            vec![
                format!("The rains failed, and *{civ}* starved."),
                format!("Drought emptied the barns of *{civ}*, and the poor went hungry."),
                format!("Famine followed the dry years in *{civ}*."),
            ]
        } else {
            vec![
                format!("There was too little food in *{civ}*, and the poor went hungry."),
                format!("*{civ}* had grown past what its fields could feed, and famine followed."),
            ]
        };
        if let Some(famine) =
            self.report_why(event::COLLAPSE, &[id], home, false, &texts, cause, why)
        {
            self.trace_set(trace::HUNGER, u32::from(id), famine);
        }
    }

    /// Rich in oil and gold, poor in order.
    fn catch_curse(&mut self, id: u16) {
        let b = &self.livelihood.books[id as usize];
        if curse_of(b) < 5.0 || b.told & TOLD_CURSE != 0 {
            return;
        }
        self.livelihood.books[id as usize].told |= TOLD_CURSE;
        if !self.dice.livelihood.chance(0.6) {
            return;
        }
        let (civ, home) = (self.civ_name(id), self.civ(id).home);
        let texts = [
            format!(
                "Mine money enriched the court of *{civ}*, but the common people saw little of it."
            ),
            format!(
                "Easy riches in *{civ}* bred corruption, and its farms and workshops were let go."
            ),
            format!("*{civ}* lived off its mines, and rivals plotted for the spoils."),
        ];
        self.report_why(
            event::ECONOMY,
            &[id],
            home,
            false,
            &texts,
            0,
            "a realm living off its mines",
        );
    }

    // ---- Every few years ----

    /// Counts what each civ has, every five years: coasts, salt, woods.
    fn survey_civs(&mut self) {
        for b in &mut self.livelihood.books {
            b.coast = false;
            b.cold_coast = false;
            b.salt = false;
            b.woods = 0;
            b.cleared = 0;
            b.gated = 0;
        }
        for r in 1..self.owner.len() {
            let owner = self.owner[r] as usize;
            if owner == 0 {
                continue;
            }
            let land = &self.world.regions[r];
            let cold = latitude(f64::from(land.y)) >= 0.45;
            let gated = self.livelihood.gate_until[r] > self.year;
            let salt = self.holds(r as u16, Good::Salt);
            let wood = self.livelihood.wood[r];
            let coast = land.coast;
            let b = &mut self.livelihood.books[owner];
            b.coast |= coast;
            b.cold_coast |= coast && cold;
            b.salt |= salt;
            b.gated = b.gated.saturating_add(u8::from(gated));
            if wood >= 0.0 {
                b.woods += 1;
                b.cleared += u16::from(wood < 0.4);
            }
        }
        for id in self.realms() {
            let partner_salt = self.partners_with_salt(id);
            let b = &mut self.livelihood.books[id as usize];
            b.salted = b.salt || partner_salt;
            if b.salt && self.civs[id as usize].knowledge >= 1.0 {
                b.rent += 0.3;
            }
            self.keep_salt_story(id);
            self.check_timber(id);
            self.hunt_whales(id);
            self.keep_health_water(id);
        }
    }

    fn partners_with_salt(&self, id: u16) -> bool {
        self.pacts.iter().any(|(&(a, b), pact)| {
            let other = if a == id {
                b
            } else if b == id {
                a
            } else {
                return false;
            };
            matches!(pact.status, status::TRADE | status::ALLIED)
                && self.livelihood.books[other as usize].salt
        })
    }

    fn keep_salt_story(&mut self, id: u16) {
        let b = &self.livelihood.books[id as usize];
        let k = self.civ(id).knowledge;
        if !b.salt || !(0.8..1.6).contains(&k) || b.told & TOLD_SALT != 0 {
            return;
        }
        self.livelihood.books[id as usize].told |= TOLD_SALT;
        if !self.dice.livelihood.chance(0.4) {
            return;
        }
        let (civ, home) = (self.civ_name(id), self.civ(id).home);
        let texts = [
            format!("Cakes of salt passed for money in the markets of *{civ}*."),
            format!("*{civ}* paid its soldiers in salt, and its salt pans grew rich."),
            format!(
                "Salted fish and meat kept through winter in *{civ}*, and salt was worth its weight."
            ),
        ];
        self.report_why(
            event::ECONOMY,
            &[id],
            home,
            false,
            &texts,
            0,
            "salt was scarce and everyone needed it",
        );
    }

    fn check_timber(&mut self, id: u16) {
        let b = &self.livelihood.books[id as usize];
        let (k, regions) = (self.civ(id).knowledge, self.civ(id).regions);
        let thin = if b.woods > 0 {
            b.cleared * 2 >= b.woods
        } else {
            regions >= 12 && k >= 2.0
        };
        let short = thin && (1.5..4.8).contains(&k) && b.coal == 0.0;
        let (was, told) = (b.short, b.short_told);
        self.livelihood.books[id as usize].short = short;
        if !short || was || self.year.saturating_sub(told) < 60 {
            return;
        }
        self.livelihood.books[id as usize].short_told = self.year;
        if !self.dice.livelihood.chance(0.6) {
            return;
        }
        let (civ, home) = (self.civ_name(id), self.civ(id).home);
        let texts = [
            format!("*{civ}* ran short of timber, and its shipyards and furnaces went hungry."),
            format!("The forests around the cities of *{civ}* were felled, and wood grew dear."),
            format!(
                "Charcoal burners stripped the hills of *{civ}*, and timber had to be shipped in."
            ),
        ];
        self.report_why(
            event::ECONOMY,
            &[id],
            home,
            false,
            &texts,
            0,
            "forests felled faster than they grew",
        );
    }

    /// Whale oil lights the lamps until oil from the ground replaces it.
    fn hunt_whales(&mut self, id: u16) {
        let b = &self.livelihood.books[id as usize];
        let (k, year) = (self.civ(id).knowledge, self.year);
        let (until, oil, cold) = (b.whaling_until, b.oil, b.cold_coast);
        let hunting = until > year;
        if hunting && (oil > 0.0 || k >= 4.6) {
            self.livelihood.books[id as usize].whaling_until = year;
            self.end_whaling(id);
        } else if hunting {
            self.livelihood.books[id as usize].rent += 0.4;
        } else if cold
            && (3.2..4.4).contains(&k)
            && until == i32::MIN
            && self.dice.livelihood.chance(0.08)
        {
            let years = self.dice.livelihood.between(50, 90);
            self.livelihood.books[id as usize].whaling_until = year + years;
            if self.news(STORY_WHALES).1 {
                self.livelihood.books[id as usize].told |= TOLD_WHALES;
                self.tell_whales(id, true);
            }
        } else if until != i32::MIN && until <= year && until > year - 5 {
            self.end_whaling(id);
        }
    }

    /// The end of whaling is only worth a line where its start was told.
    fn end_whaling(&mut self, id: u16) {
        let b = &mut self.livelihood.books[id as usize];
        if b.told & TOLD_WHALES != 0 {
            b.told &= !TOLD_WHALES;
            self.tell_whales(id, false);
        }
    }

    fn tell_whales(&mut self, id: u16, start: bool) {
        let (civ, home) = (self.civ_name(id), self.civ(id).home);
        let texts = if start {
            [
                format!(
                    "Whalers of *{civ}* sailed north, and whale oil lit the lamps of its cities."
                ),
                format!("*{civ}* hunted whales for lamp oil, and its harbors smelled of blubber."),
                format!(
                    "Whale oil filled the lamps of *{civ}*, and whaling ships left every spring."
                ),
            ]
        } else {
            [
                format!("The whales grew scarce, and *{civ}* turned to oil from the ground."),
                format!("Lamps of *{civ}* switched to kerosene as the whaling fleets came home."),
                format!("Whaling ended in *{civ}*: the seas were empty and oil was cheaper."),
            ]
        };
        self.report_why(
            event::ECONOMY,
            &[id],
            home,
            false,
            &texts,
            0,
            if start {
                "lamps needed oil and whales were plenty"
            } else {
                "empty seas and cheaper oil"
            },
        );
    }

    // ---- Rivers, pastures and herds ----

    /// Neighbors on one river quarrel over water in droughts and over dams.
    fn watch_rivers(&mut self) {
        if self.year.rem_euclid(5) != 1 {
            return;
        }
        for thirst in self.livelihood.thirst.iter_mut() {
            *thirst = false;
        }
        for index in 0..self.livelihood.river_pairs.len() {
            let (a, b) = self.livelihood.river_pairs[index];
            let (oa, ob) = (self.owner[a as usize], self.owner[b as usize]);
            if oa == 0 || ob == 0 || oa == ob {
                continue;
            }
            let dam_a = self.livelihood.works[a as usize] & DAM != 0;
            let dam_b = self.livelihood.works[b as usize] & DAM != 0;
            if dam_a || dam_b {
                let downstream = if dam_a { b } else { a };
                self.livelihood.thirst[downstream as usize] = true;
            }
            let dry = self.drought[a as usize] > 0 && self.drought[b as usize] > 0;
            if !(dam_a || dam_b || dry) || !self.dice.livelihood.chance(0.12) {
                continue;
            }
            let key = (oa.min(ob), oa.max(ob));
            if self
                .livelihood
                .quarrels
                .get(&key)
                .is_some_and(|&until| until > self.year)
            {
                continue;
            }
            self.livelihood.quarrels.insert(key, self.year + 20);
            self.quarrel(key, a, dam_a || dam_b);
        }
        let year = self.year;
        self.livelihood.quarrels.retain(|_, until| *until > year);
    }

    /// Water cools two civs towards each other's throats.
    fn quarrel(&mut self, key: (u16, u16), region: u16, dam: bool) {
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.warmth = (pact.warmth - 0.25).max(-1.0);
        }
        if !self.dice.livelihood.chance(0.6) {
            return;
        }
        let (a, b) = (self.civ_name(key.0), self.civ_name(key.1));
        let place = self.region_name(region).to_owned();
        let texts = if dam {
            vec![
                format!(
                    "*{a}* dammed the river at {place}, and the fields of *{b}* downstream ran dry."
                ),
                format!("*{b}* protested the dam of *{a}* on the shared river near {place}."),
                format!(
                    "A dam at {place} left *{b}* short of water, and *{a}* refused to open it."
                ),
            ]
        } else {
            vec![
                format!(
                    "In the drought, *{a}* and *{b}* fought over the last water of the river near {place}."
                ),
                format!("*{a}* and *{b}* both claimed the river at {place} as the wells failed."),
                format!("Herders of *{a}* and *{b}* clashed at the river by {place} for water."),
            ]
        };
        self.report_why(
            event::DIPLOMACY,
            &[key.0, key.1],
            region,
            false,
            &texts,
            0,
            if dam {
                "a dam upstream took the water"
            } else {
                "wells failing in a dry spell"
            },
        );
    }

    /// Herders let their flocks into a farmer's fields, and the border heats up.
    fn quarrel_over_pasture(&mut self) {
        if self.year.rem_euclid(10) != 3 {
            return;
        }
        let pairs: Vec<((u16, u16), u16)> = self
            .pacts
            .iter()
            .filter(|(_, pact)| pact.border > 0 && pact.status != status::WAR)
            .map(|(&key, pact)| (key, pact.focus))
            .collect();
        for (key, focus) in pairs {
            let (a, b) = (self.herder(key.0), self.herder(key.1));
            if a == b
                || !matches!(
                    self.world.regions[focus as usize].biome,
                    biome::STEPPE | biome::GRASSLAND
                )
            {
                continue;
            }
            if !self.dice.livelihood.chance(0.08) {
                continue;
            }
            let (herd, farm) = if a { key } else { (key.1, key.0) };
            if let Some(pact) = self.pacts.get_mut(&key) {
                pact.warmth = (pact.warmth - 0.2).max(-1.0);
            }
            self.livelihood.scar[focus as usize] = 0.9;
            self.livelihood.scar_until[focus as usize] = self.year + 5;
            if self
                .livelihood
                .squabbles
                .get(&key)
                .is_some_and(|&until| until > self.year)
                || !self.dice.livelihood.chance(0.15)
            {
                continue;
            }
            self.livelihood.squabbles.insert(key, self.year + 60);
            let (herd_name, farm_name) = (self.civ_name(herd), self.civ_name(farm));
            let place = self.region_name(focus).to_owned();
            let texts = [
                format!(
                    "Flocks of *{herd_name}* trampled the barley of *{farm_name}* near {place}."
                ),
                format!(
                    "Farmers of *{farm_name}* and herders of *{herd_name}* fought over grass at {place}."
                ),
                format!(
                    "*{farm_name}* fenced its fields at {place}, and the herders of *{herd_name}* tore it down."
                ),
            ];
            self.report_why(
                event::DIPLOMACY,
                &[herd, farm],
                focus,
                false,
                &texts,
                0,
                "herders and farmers sharing the same land",
            );
        }
    }

    /// A people of the steppe or with many horses lives by its herds.
    fn herder(&self, id: u16) -> bool {
        let civ = self.civ(id);
        civ.stage != stage::TRIBE
            && (self.world.regions[civ.home as usize].biome == biome::STEPPE
                || civ.path == crate::contract::path::HORSES
                || self.holds(civ.home, Good::Horses))
    }

    /// Where people live close to their animals, new sicknesses jump to them.
    fn cross_from_herds(&mut self) {
        if self.year.rem_euclid(10) != 7 || !self.dice.livelihood.chance(0.08) {
            return;
        }
        let slots = self.owner.len() as u32 - 1;
        for _ in 0..10 {
            let r = 1 + self.dice.livelihood.below(slots) as u16;
            let slot = r as usize;
            let herds = matches!(
                self.world.regions[slot].biome,
                biome::STEPPE | biome::GRASSLAND
            ) || self.holds(r, Good::Horses);
            if !herds || self.people[slot] < 500.0 || !(0.3..3.5).contains(&self.knowledge[slot]) {
                continue;
            }
            if !self.outbreak_at(r) {
                continue;
            }
            let owner = self.owner[slot];
            if owner != 0 && self.dice.livelihood.chance(0.5) {
                let (civ, place) = (self.civ_name(owner), self.region_name(r).to_owned());
                let texts = [
                    format!(
                        "A murrain jumped from the herds to the herders at {place}, and *{civ}* fell sick."
                    ),
                    format!("A new fever passed from cattle to people around {place} in *{civ}*."),
                    format!(
                        "Sickness came from the animals kept near {place}, and spread among *{civ}*."
                    ),
                ];
                self.report_why(
                    event::DISASTER,
                    &[owner],
                    r,
                    false,
                    &texts,
                    0,
                    "fever passing from cattle to people",
                );
            }
            return;
        }
    }

    // ---- What the rest of the world sees ----

    pub fn livelihood_effect(&self, civ: u16) -> Effect {
        let Some(b) = self.books(civ) else {
            return Effect::NONE;
        };
        if self.civ(civ).stage == stage::TRIBE {
            return Effect::NONE;
        }
        let mut wealth = 1.0 + (0.03 * b.rent).min(0.15);
        let mut arms = 1.0;
        let mut stability = -0.1 * (b.hunger * 3.0).min(1.0);
        let mut temper = 0.04 * (b.hunger * 3.0).min(1.0);
        if b.short {
            wealth *= 0.96;
            arms *= 0.95;
        }
        if b.gated > 0 {
            wealth *= 1.0 - 0.01 * f64::from(b.gated.min(3));
        }
        if self.year < b.scurvy_until {
            wealth *= 0.97;
            arms *= 0.95;
        }
        if self.year < b.sick_until {
            stability -= 0.03;
        }
        if b.lore & AGED != 0 {
            wealth *= 0.98;
        }
        if curse_of(b) >= 5.0 {
            stability -= 0.04;
            temper += 0.04;
        }
        if self.year < self.livelihood.crisis_until && self.civ(civ).age >= age::MODERN {
            if b.oil > 0.0 {
                wealth *= 1.06;
            } else {
                wealth *= 0.94;
                stability -= 0.05;
                temper += 0.03;
            }
        }
        Effect {
            stability: stability.clamp(-0.2, 0.05),
            temper,
            arms,
            wealth,
            ..Effect::NONE
        }
    }
}

/// How much of a civ's riches comes out of the ground and into few hands.
fn curse_of(b: &Books) -> f64 {
    b.oil + 0.5 * b.gold
}

/// What the customs of a realm need to know about its health and food.
pub struct LifeFacts {
    pub medicine: f64,
    pub hunger: f64,
    pub plague_year: i32,
    pub sick_until: i32,
    pub famine_until: i32,
    pub staple: &'static str,
}

impl History {
    /// Medicine, hunger, plague and the main crop of a realm, for `customs.rs`.
    pub fn life_facts(&self, civ: u16) -> Option<LifeFacts> {
        let b = self.books(civ)?;
        let home = usize::from(self.civ(civ).home);
        let s = &self.livelihood;
        let fit = s.fit.get(home)?;
        let ramp = s
            .ramp
            .get(usize::from(self.world.regions.get(home)?.landmass))?;
        let staple = (0..CROPS)
            .map(|c| (fit[c] * ramp[c], c))
            .filter(|&(score, _)| score > 0.0)
            .fold(None, |best: Option<(f64, usize)>, now| {
                if best.is_none_or(|b| now.0 > b.0) {
                    Some(now)
                } else {
                    best
                }
            });
        Some(LifeFacts {
            medicine: medicine(b),
            hunger: b.hunger,
            plague_year: b.plague_seen,
            sick_until: b.sick_until,
            famine_until: b.famine_until,
            staple: staple.map_or("", |(_, crop)| CROP_NAMES[crop]),
        })
    }
}

/// How far medicine has come, 0 to 1.
fn medicine(b: &Books) -> f64 {
    let has = |bit: u16, worth: f64| if b.lore & bit != 0 { worth } else { 0.0 };
    has(HERBS, 0.1)
        + has(HOSPITALS, 0.15)
        + has(SURGERY, 0.2)
        + has(VACCINES, 0.2)
        + has(ANTIBIOTICS, 0.35) * (1.0 - b.resist)
}

/// Better farming for the lands that can use it.
fn grain_lore(lore: u16, b: u8) -> f64 {
    let farmland = matches!(b, biome::GRASSLAND | biome::FOREST | biome::STEPPE);
    let mut food = 1.0;
    if lore & ROTATION != 0 && farmland {
        food *= 1.03;
    }
    if lore & FERTILIZER != 0 && !matches!(b, biome::DESERT | biome::SNOW | biome::TUNDRA) {
        food *= 1.03;
    }
    if lore & TRACTORS != 0 && farmland {
        food *= 1.02;
    }
    food
}

fn capital(text: &str) -> String {
    let mut chars = text.chars();
    chars
        .next()
        .map(|first| first.to_uppercase().chain(chars).collect())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gross_overpopulation_starves_far_harder_than_a_near_one() {
        let near = famine_deaths(1.05, 1.0, 0.0);
        let gross = famine_deaths(3.0, 1.0, 0.0);
        assert!(near > 0.0);
        assert!(gross > 20.0 * near, "near {near}, gross {gross}");
        assert_eq!(famine_deaths(1.0, 1.0, 0.0), 0.0);
    }

    #[test]
    fn a_worse_famine_leaves_a_longer_scar() {
        let near = next_famine_stress(0.0, 0.05);
        let gross = next_famine_stress(0.0, 2.0);
        assert!(gross > 10.0 * near);
        let years_to_recover = |mut stress: f64| {
            let mut years = 0;
            while stress > 0.0 {
                stress = next_famine_stress(stress, 0.0);
                years += 1;
            }
            years
        };
        assert!(years_to_recover(gross) > 4 * years_to_recover(near));
    }
}
