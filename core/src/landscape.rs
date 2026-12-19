//! The land itself: rivers that wander, deltas, lakes, springs, glaciers, oases, volcanic soil,
//! land bridges, silting harbors, polders, cliffs, plateaus, mangroves and named peaks.
//!
//! The map's cells never change during a run (the page gets them once). So everything here lives
//! at the level of regions: how much a region feeds, who can attack it, where caravans can
//! cross, what a harbor earns. The features are found once from the world, then drift slowly:
//!
//! - A river leaves one region for a neighbor over a few decades (`flow`), every few centuries.
//! - River mouths build deltas in mild eras. Lakes shrink in long hot spells.
//! - The sea level follows the climate slowly. It drowns low land bridges and low islands.
//! - Cold eras grow glaciers on the mountains. When they melt, the valleys below get water.
//! - Oases feed caravans across deserts. When a well fails, the road closes (see `routes.rs`).
//! - Harbors of towns silt up. A new port rises, or rich states dredge. Rich states in the
//!   industrial age also win land from the sea.
//! - Cliffs, mangroves, plateaus and ice make landings and attacks harder (`campaigns.rs`).
//! - Fjord people raid in the age of oars and sails.
//! - The highest peaks have names and heights, are measured, and are one day climbed.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    contract::{
        CELLS, WIDTH, age, biome, climate_era, event, land_state, route_kind, size, stage, status,
    },
    effects::Effect,
    hash::StateHasher,
    history::History,
    plates::across,
    worldgen::{FLAG_COAST, latitude},
};

// Marks on a region. The first group follows from the world, the second changes.
const CLIFF: u16 = 1;
const MANGROVE: u16 = 2;
const PLATEAU: u16 = 4;
const FJORD: u16 = 8;
const LOW: u16 = 16;
const SPRING: u16 = 32;
const ISLAND: u16 = 64;
const GLACIER: u16 = 128;
const OASIS: u16 = 256;
const RECLAIMED: u16 = 512;
const SILTED: u16 = 1024;
const NEWPORT: u16 = 2048;
const ADVANCED: u16 = 4096;
const DROWNED: u16 = 8192;
const DRY: u16 = 16384;

/// A coast cell this high makes a cliff.
const CLIFF_AT: u8 = 124;
/// Land below this is low enough to flood. The same line as in `climate.rs`.
const LOW_AT: u8 = 108;

/// Kinds of stories, each rationed so no feature is the whole story.
mod told {
    pub const RIVER: u8 = 0;
    pub const DELTA: u8 = 1;
    pub const LAKE: u8 = 2;
    pub const BRIDGE: u8 = 3;
    pub const SPRING: u8 = 4;
    pub const GLACIER: u8 = 5;
    pub const RAID: u8 = 6;
    pub const OASIS: u8 = 7;
    pub const SOIL: u8 = 8;
    pub const SILT: u8 = 9;
    pub const POLDER: u8 = 10;
    pub const REPULSED: u8 = 11;
    pub const PEAK: u8 = 12;
    pub const SINK: u8 = 13;
    pub const LONELY: u8 = 14;
    pub const SPA: u8 = 15;
    pub const SALT: u8 = 16;
}

/// Years that must pass between two stories of the same kind anywhere in the world.
const WORLD_GAP: [i32; 17] = [
    40, 60, 50, 30, 120, 90, 70, 60, 40, 100, 60, 35, 20, 60, 120, 120, 120,
];

/// Years of irrigation in dry country before salt starts to build in the soil.
const SALT_AFTER: u16 = 120;
/// Salt in the soil at which the fields are first told of.
const SALT_TOLD: f64 = 0.16;

const PEAK_STARTS: [&str; 12] = [
    "Kar", "Ven", "Ard", "Sol", "Thal", "Gor", "Ist", "Bel", "Ner", "Hal", "Dun", "Mor",
];
const PEAK_ENDS: [&str; 8] = [
    "anda", "ethor", "uvar", "orim", "akesh", "ilun", "eron", "azad",
];
const LAKE_STARTS: [&str; 10] = [
    "Mir", "Tal", "Oss", "Ren", "Vail", "Cor", "Ish", "Nem", "Dov", "Lun",
];
const LAKE_ENDS: [&str; 6] = ["ena", "ova", "ine", "abi", "ora", "ule"];

/// A named mountain.
struct Peak {
    region: u16,
    name: String,
    /// Height in meters.
    metres: u32,
    surveyed: bool,
    /// Year of the first ascent, or 0.
    climbed: i32,
}

/// A narrow low neck of land that holds two parts of a landmass together.
struct Bridge {
    region: u16,
    /// Sea level at which it is drowned.
    drowns_at: f64,
    /// The regions on each side, in id order.
    sides: Vec<Vec<u16>>,
}

struct Lake {
    name: String,
    shore: Vec<u16>,
    /// 1 is full, 0 is dry.
    level: f64,
    /// 0 full, 1 low, 2 dry.
    phase: u8,
}

/// A river in the middle of moving from one region to its neighbor.
#[derive(Clone, Copy)]
struct Shift {
    from: u16,
    to: u16,
    /// Years it takes.
    years: u16,
}

/// What a civ holds of all this, counted every year.
#[derive(Clone, Default)]
struct Tally {
    springs: u8,
    oases: u8,
    ports: u8,
    silted: u8,
    reclaimed: u8,
    fjords: u8,
    peaks: u8,
    plateau: bool,
    cut: bool,
}

#[derive(Default)]
pub struct LandscapeState {
    marks: Vec<u16>,
    /// How much river runs through a region, 0 to 1.
    flow: Vec<f64>,
    /// New land built at a river mouth, 0 to 0.24.
    delta: Vec<f64>,
    /// Volcanic soil, 0 to 0.2.
    soil: Vec<f64>,
    /// Silt in a harbor, 0 to 1.
    silt: Vec<f64>,
    ice: Vec<f64>,
    /// Meltwater in the valleys below a glacier that retreated, 1 to 0.
    melt: Vec<f64>,
    /// How much a shrunken lake takes from its shore, 0 to 0.2.
    thirst: Vec<f64>,
    /// Whether the ash of a volcano lay on the region last year.
    ashed: Vec<bool>,
    /// Salt in the soil of irrigated dry land, 0 to 0.8.
    salt: Vec<f64>,
    /// Years a dry region has been watered from the river.
    watered: Vec<u16>,
    sea: f64,
    peaks: Vec<Peak>,
    bridges: Vec<Bridge>,
    lakes: Vec<Lake>,
    /// Regions with an oasis, and the year its well works again if it failed.
    oases: Vec<(u16, i32)>,
    shift: Option<Shift>,
    next_shift: i32,
    /// Until when a civ's learning is lifted by an ascent.
    boost: BTreeMap<u16, i32>,
    told: BTreeMap<(u8, u16), i32>,
    /// Derived each year. Not state.
    tally: Vec<Tally>,
}

impl LandscapeState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for &m in &self.marks {
            hasher.u16(m);
        }
        for list in [
            &self.flow,
            &self.delta,
            &self.soil,
            &self.silt,
            &self.ice,
            &self.melt,
            &self.thirst,
            &self.salt,
        ] {
            for &x in list {
                hasher.f64(x);
            }
        }
        for &a in &self.ashed {
            hasher.bytes(&[u8::from(a)]);
        }
        for &w in &self.watered {
            hasher.u16(w);
        }
        hasher.f64(self.sea);
        for p in &self.peaks {
            hasher.u16(p.region);
            hasher.str(&p.name);
            hasher.u32(p.metres);
            hasher.bytes(&[u8::from(p.surveyed)]);
            hasher.i32(p.climbed);
        }
        for b in &self.bridges {
            hasher.u16(b.region);
            hasher.f64(b.drowns_at);
            for side in &b.sides {
                hasher.u32(side.len() as u32);
            }
        }
        for l in &self.lakes {
            hasher.str(&l.name);
            hasher.f64(l.level);
            hasher.bytes(&[l.phase]);
            for &r in &l.shore {
                hasher.u16(r);
            }
        }
        for &(region, back) in &self.oases {
            hasher.u16(region);
            hasher.i32(back);
        }
        if let Some(s) = &self.shift {
            hasher.u16(s.from);
            hasher.u16(s.to);
            hasher.u16(s.years);
        }
        hasher.i32(self.next_shift);
        for (&civ, &until) in &self.boost {
            hasher.u16(civ);
            hasher.i32(until);
        }
        for (&(kind, key), &year) in &self.told {
            hasher.bytes(&[kind]);
            hasher.u16(key);
            hasher.i32(year);
        }
    }
}

/// What the cells say about one region.
#[derive(Clone, Copy, Default)]
struct CellStats {
    cells: u32,
    sum: u32,
    max: u8,
    coast: u32,
    high_coast: u32,
    low_coast: u32,
}

impl CellStats {
    fn mean(&self) -> f64 {
        f64::from(self.sum) / f64::from(self.cells.max(1))
    }
}

fn cell_stats(history: &History) -> Vec<CellStats> {
    let world = &history.world;
    let mut stats = vec![CellStats::default(); history.owner.len()];
    for i in 0..CELLS {
        let region = world.cell_region[i] as usize;
        if region == 0 {
            continue;
        }
        let (s, e) = (&mut stats[region], world.elevation[i]);
        s.cells += 1;
        s.sum += u32::from(e);
        s.max = s.max.max(e);
        if world.flags[i] & FLAG_COAST != 0 {
            s.coast += 1;
            s.high_coast += u32::from(e >= CLIFF_AT);
            s.low_coast += u32::from(e < LOW_AT);
        }
    }
    stats
}

/// Meters with a thousands comma.
fn meters(m: u32) -> String {
    format!("{},{:03}", m / 1_000, m % 1_000)
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_landscape(&mut self) {
        let slots = self.owner.len();
        let stats = cell_stats(self);
        let mut marks = vec![0u16; slots];
        let mut landmass: BTreeMap<u16, u32> = BTreeMap::new();
        for land in self.world.regions.iter().skip(1) {
            *landmass.entry(land.landmass).or_default() += 1;
        }
        for (region, mark) in marks.iter_mut().enumerate().skip(1) {
            let land = &self.world.regions[region];
            let s = &stats[region];
            let lat = latitude(f64::from(land.y));
            let mut m = 0;
            if land.coast && s.coast > 0 && f64::from(s.low_coast) >= 0.12 * f64::from(land.area) {
                m |= LOW;
            }
            if land.coast && s.coast >= 3 && f64::from(s.high_coast) >= 0.5 * f64::from(s.coast) {
                m |= CLIFF;
            }
            let wet = land.biome == biome::JUNGLE
                || (lat < 0.3 && matches!(land.biome, biome::FOREST | biome::GRASSLAND));
            if land.coast && m & LOW != 0 && wet && lat < 0.4 {
                m |= MANGROVE;
            }
            let steep = land
                .neighbors
                .iter()
                .any(|&n| self.world.regions[n as usize].biome == biome::MOUNTAIN);
            if land.coast && lat >= 0.45 && (m & CLIFF != 0 || steep) {
                m |= FJORD;
            }
            if !matches!(land.biome, biome::MOUNTAIN | biome::SNOW)
                && land.neighbors.len() >= 3
                && s.mean() >= 150.0
            {
                let lower = land
                    .neighbors
                    .iter()
                    .filter(|&&n| stats[n as usize].mean() < s.mean() - 14.0)
                    .count();
                if lower * 2 >= land.neighbors.len() {
                    m |= PLATEAU;
                }
            }
            if matches!(land.biome, biome::MOUNTAIN | biome::SNOW) && (lat >= 0.25 || s.max >= 235)
            {
                m |= GLACIER;
            }
            if landmass[&land.landmass] <= 6 {
                m |= ISLAND;
            }
            *mark = m;
        }
        self.landscape.flow = (0..slots)
            .map(|r| f64::from(u8::from(r != 0 && self.world.regions[r].river)))
            .collect();
        self.landscape.delta = vec![0.0; slots];
        self.landscape.silt = vec![0.0; slots];
        self.landscape.ice = vec![0.0; slots];
        self.landscape.melt = vec![0.0; slots];
        self.landscape.thirst = vec![0.0; slots];
        self.landscape.ashed = vec![false; slots];
        self.landscape.salt = vec![0.0; slots];
        self.landscape.watered = vec![0; slots];
        self.landscape.sea = self.climate.temperature;
        self.landscape.marks = marks;
        self.find_soil();
        self.find_springs();
        self.find_oases();
        self.find_peaks(&stats);
        self.find_bridges(&stats);
        self.find_lakes();
        let first = self.dice.landscape.between(250, 600);
        self.landscape.next_shift = self.year + first;
    }

    /// Soil is richer near a volcano.
    fn find_soil(&mut self) {
        let fires = self.volcano_regions();
        let mut soil = vec![0.0; self.owner.len()];
        for (region, slot) in soil.iter_mut().enumerate().skip(1) {
            let near = fires
                .iter()
                .map(|&v| self.distance(v, region as u16))
                .fold(f64::MAX, f64::min);
            if near < 24.0 {
                *slot = 0.12 * (1.0 - near / 30.0);
            }
        }
        self.landscape.soil = soil;
    }

    fn find_springs(&mut self) {
        let slots = self.owner.len() as u16;
        let pool: Vec<u16> = (1..slots)
            .filter(|&r| {
                let land = &self.world.regions[r as usize];
                land.fire > 0.3 && !matches!(land.biome, biome::SNOW | biome::DESERT)
            })
            .collect();
        let mut chosen: Vec<u16> = Vec::new();
        for _ in 0..600 {
            if chosen.len() >= 7 || pool.is_empty() {
                break;
            }
            let region = *self.dice.landscape.pick(&pool);
            if chosen.iter().all(|&c| self.distance(c, region) > 45.0) {
                chosen.push(region);
            }
        }
        for region in chosen {
            self.landscape.marks[region as usize] |= SPRING;
        }
    }

    fn find_oases(&mut self) {
        let slots = self.owner.len() as u16;
        let pool: Vec<u16> = (1..slots)
            .filter(|&r| {
                let land = &self.world.regions[r as usize];
                land.biome == biome::DESERT
                    && land
                        .neighbors
                        .iter()
                        .any(|&n| self.world.regions[n as usize].biome == biome::DESERT)
            })
            .collect();
        let mut chosen: Vec<u16> = Vec::new();
        for _ in 0..600 {
            if chosen.len() >= 9 || pool.is_empty() {
                break;
            }
            let region = *self.dice.landscape.pick(&pool);
            if chosen.iter().all(|&c| self.distance(c, region) > 30.0) {
                chosen.push(region);
            }
        }
        chosen.sort_unstable();
        for region in chosen {
            self.landscape.marks[region as usize] |= OASIS;
            self.landscape.oases.push((region, 0));
        }
    }

    fn find_peaks(&mut self, stats: &[CellStats]) {
        let mut high: Vec<u16> = (1..self.owner.len() as u16)
            .filter(|&r| self.world.regions[r as usize].biome == biome::MOUNTAIN)
            .collect();
        high.sort_by_key(|&r| (std::cmp::Reverse(stats[r as usize].max), r));
        let mut chosen: Vec<u16> = Vec::new();
        for region in high {
            if chosen.len() >= 8 {
                break;
            }
            if chosen.iter().all(|&c| self.distance(c, region) > 40.0) {
                chosen.push(region);
            }
        }
        let mut names: BTreeSet<String> = BTreeSet::new();
        for region in chosen {
            let name = loop {
                let dice = &mut self.dice.landscape;
                let name = format!("Mount {}{}", dice.pick(&PEAK_STARTS), dice.pick(&PEAK_ENDS));
                if names.insert(name.clone()) {
                    break name;
                }
            };
            let top = i64::from(stats[region as usize].max);
            let metres = ((8_850 - (255 - top) * 140).max(3_000) / 10 * 10) as u32;
            self.landscape.peaks.push(Peak {
                region,
                name,
                metres,
                surveyed: false,
                climbed: 0,
            });
        }
    }

    /// Low coasts where a neck of land joins two parts of one landmass.
    fn find_bridges(&mut self, stats: &[CellStats]) {
        let mut found: Vec<Bridge> = Vec::new();
        for region in 1..self.owner.len() as u16 {
            let land = &self.world.regions[region as usize];
            if !land.coast || land.neighbors.len() < 2 || stats[region as usize].mean() >= 150.0 {
                continue;
            }
            let sides = self.sides_without(region);
            if sides.len() >= 2 && sides[0].len() >= 3 && sides[1].len() >= 2 {
                found.push(Bridge {
                    region,
                    drowns_at: 0.0,
                    sides,
                });
            }
        }
        while found.len() > 10 {
            let drop = self.dice.landscape.below(found.len() as u32) as usize;
            found.remove(drop);
        }
        for bridge in &mut found {
            bridge.drowns_at = self.dice.landscape.range(0.25, 2.2);
        }
        self.landscape.bridges = found;
    }

    /// The parts of its landmass left when a region is taken out, biggest first.
    fn sides_without(&self, region: u16) -> Vec<Vec<u16>> {
        let mass = self.world.regions[region as usize].landmass;
        let mut seen = vec![false; self.owner.len()];
        seen[region as usize] = true;
        let mut sides: Vec<Vec<u16>> = Vec::new();
        for &start in &self.world.regions[region as usize].neighbors {
            if seen[start as usize] || self.world.regions[start as usize].landmass != mass {
                continue;
            }
            let mut side = vec![start];
            seen[start as usize] = true;
            let mut at = 0;
            while at < side.len() {
                for &n in &self.world.regions[side[at] as usize].neighbors {
                    if !seen[n as usize] {
                        seen[n as usize] = true;
                        side.push(n);
                    }
                }
                at += 1;
            }
            side.sort_unstable();
            sides.push(side);
        }
        sides.sort_by_key(|s| (std::cmp::Reverse(s.len()), s[0]));
        sides
    }

    /// Water cells that touch no ocean are lakes.
    fn find_lakes(&mut self) {
        let world = &self.world;
        let (w, h) = (WIDTH as usize, CELLS / WIDTH as usize);
        let water = |i: usize| world.biome[i] <= biome::OCEAN_SHALLOW;
        let mut label = vec![0u32; CELLS];
        let mut groups: Vec<Vec<usize>> = Vec::new();
        for start in 0..CELLS {
            if !water(start) || label[start] != 0 {
                continue;
            }
            let id = groups.len() as u32 + 1;
            label[start] = id;
            let mut cells = vec![start];
            let mut at = 0;
            while at < cells.len() {
                let i = cells[at];
                at += 1;
                let (x, y) = (i % w, i / w);
                let mut next = vec![y * w + (x + 1) % w, y * w + (x + w - 1) % w];
                if y > 0 {
                    next.push(i - w);
                }
                if y + 1 < h {
                    next.push(i + w);
                }
                for n in next {
                    if water(n) && label[n] == 0 {
                        label[n] = id;
                        cells.push(n);
                    }
                }
            }
            groups.push(cells);
        }
        let mut lakes: Vec<(usize, Vec<u16>)> = Vec::new();
        for cells in &groups {
            if !(10..=4_000).contains(&cells.len()) {
                continue;
            }
            let mut shore: BTreeSet<u16> = BTreeSet::new();
            for &i in cells {
                let (x, y) = (i % w, i / w);
                let mut next = vec![y * w + (x + 1) % w, y * w + (x + w - 1) % w];
                if y > 0 {
                    next.push(i - w);
                }
                if y + 1 < h {
                    next.push(i + w);
                }
                for n in next {
                    if world.cell_region[n] != 0 {
                        shore.insert(world.cell_region[n]);
                    }
                }
            }
            if !shore.is_empty() {
                lakes.push((cells.len(), shore.into_iter().collect()));
            }
        }
        lakes.sort_by_key(|(size, shore)| (std::cmp::Reverse(*size), shore[0]));
        lakes.truncate(6);
        for (_, shore) in lakes {
            let dice = &mut self.dice.landscape;
            let name = format!("Lake {}{}", dice.pick(&LAKE_STARTS), dice.pick(&LAKE_ENDS));
            self.landscape.lakes.push(Lake {
                name,
                shore,
                level: 1.0,
                phase: 0,
            });
        }
    }

    // ---- Small helpers ----

    fn marked(&self, region: u16, mark: u16) -> bool {
        self.landscape
            .marks
            .get(region as usize)
            .is_some_and(|&m| m & mark != 0)
    }

    fn mark(&mut self, region: u16, mark: u16, on: bool) {
        let m = &mut self.landscape.marks[region as usize];
        *m = if on { *m | mark } else { *m & !mark };
    }

    /// The realm that owns a region, if it is more than a tribe.
    fn realm_at(&self, region: u16) -> Option<u16> {
        let owner = self.owner[region as usize];
        (owner != 0 && self.civ(owner).stage > stage::TRIBE).then_some(owner)
    }

    /// The living town in a region, as long as it is at least a village.
    fn town_at(&self, region: u16) -> Option<(u16, String)> {
        let id = self.settled[region as usize];
        let town = &self.settlements[id as usize];
        (id != 0 && town.ended.is_none() && town.size >= size::VILLAGE)
            .then(|| (id, town.name.clone()))
    }

    fn land_said(&mut self, kind: u8, key: u16, gap: i32) -> bool {
        let year = self.year;
        let told = &self.landscape.told;
        let recent =
            |slot: (u8, u16), years: i32| told.get(&slot).is_some_and(|&at| year - at < years);
        if recent((kind, key), gap) || recent((kind, 0), WORLD_GAP[usize::from(kind)]) {
            return false;
        }
        self.landscape.told.insert((kind, key), year);
        self.landscape.told.insert((kind, 0), year);
        true
    }

    /// Logs one of the texts, trying the next if one is too long for an event.
    #[allow(clippy::too_many_arguments)]
    fn land_story(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        texts: Vec<String>,
        why: &str,
    ) -> u32 {
        let first = self.dice.landscape.below(texts.len() as u32) as usize;
        let pick = (0..texts.len())
            .map(|i| &texts[(first + i) % texts.len()])
            .find(|text| text.chars().count() <= 120)
            .cloned();
        match pick {
            Some(text) => self.log_why(kind, civs, region, major, text, 0, why),
            None => 0,
        }
    }

    // ---- Each year ----

    pub fn shape_the_land(&mut self) {
        self.landscape.sea += (self.climate.temperature - self.landscape.sea) * 0.012;
        self.move_the_river();
        if self.year % 5 == 0 {
            self.build_deltas();
            self.grow_glaciers();
            self.change_lakes();
            self.silt_harbors();
            self.reclaim_land();
            self.salinize_fields();
        }
        if self.year % 3 == 0 {
            self.flood_bridges();
        }
        if self.year % 2 == 0 {
            self.dry_oases();
        }
        self.settle_ash();
        self.raid_from_fjords();
        self.visit_springs();
        self.climb_peaks();
        if self.year % 10 == 0 {
            self.find_lonely_kingdoms();
        }
        self.count_landscape();
    }

    // 226: rivers that change course.

    fn move_the_river(&mut self) {
        let Some(shift) = self.landscape.shift else {
            if self.year >= self.landscape.next_shift {
                self.start_shift();
            }
            return;
        };
        let step = 1.0 / f64::from(shift.years);
        let flow = &mut self.landscape.flow;
        flow[shift.from as usize] = (flow[shift.from as usize] - step).max(0.0);
        flow[shift.to as usize] = (flow[shift.to as usize] + step).min(1.0);
        if flow[shift.from as usize] == 0.0 && flow[shift.to as usize] >= 1.0 {
            self.landscape.shift = None;
            self.landscape.next_shift = self.year + self.dice.landscape.between(250, 650);
            self.tell_dry_town(shift);
        }
    }

    fn start_shift(&mut self) {
        let sources: Vec<u16> = (1..self.owner.len() as u16)
            .filter(|&r| {
                self.landscape.flow[r as usize] >= 1.0
                    && self.world.regions[r as usize].river
                    && (self.owner[r as usize] != 0 || self.settled[r as usize] != 0)
            })
            .collect();
        let delay = |h: &mut History| h.year + h.dice.landscape.between(40, 120);
        if sources.is_empty() {
            self.landscape.next_shift = delay(self);
            return;
        }
        let from = *self.dice.landscape.pick(&sources);
        let targets: Vec<u16> = self.world.regions[from as usize]
            .neighbors
            .iter()
            .copied()
            .filter(|&n| {
                let land = &self.world.regions[n as usize];
                self.landscape.flow[n as usize] <= 0.0
                    && !matches!(land.biome, biome::MOUNTAIN | biome::SNOW | biome::DESERT)
            })
            .collect();
        if targets.is_empty() {
            self.landscape.next_shift = delay(self);
            return;
        }
        let to = *self.dice.landscape.pick(&targets);
        let years = self.dice.landscape.between(30, 80) as u16;
        self.landscape.shift = Some(Shift { from, to, years });
        let (loser, gainer) = (self.realm_at(from), self.realm_at(to));
        let (f, t) = (
            self.region_name(from).to_owned(),
            self.region_name(to).to_owned(),
        );
        let why = "a flood sent the river to a new bed";
        if let Some(a) = loser {
            if !self.land_said(told::RIVER, from, 200) {
                return;
            }
            let name = self.civ(a).name.clone();
            let texts = match self.town_at(from) {
                Some((_, town)) => vec![
                    format!("The river left *{town}* in *{name}*, and its fields began to dry."),
                    format!(
                        "A flood moved the river away from *{town}*, and *{name}* lost its water."
                    ),
                    format!(
                        "The river around {f} cut a new bed, and *{town}* was left on dry ground."
                    ),
                ],
                None => vec![
                    format!(
                        "The river at {f} changed its course, and the farms of *{name}* dried."
                    ),
                    format!(
                        "A great flood sent the river from {f} to {t}, and *{name}* felt the loss."
                    ),
                    format!("The farmers of *{name}* watched the river leave {f}."),
                ],
            };
            let civs: Vec<u16> = [Some(a), gainer.filter(|&g| g != a)]
                .into_iter()
                .flatten()
                .collect();
            self.land_story(event::DISASTER, &civs, from, false, texts, why);
        } else if let Some(a) = gainer {
            if !self.land_said(told::RIVER, to, 200) {
                return;
            }
            let name = self.civ(a).name.clone();
            let texts = vec![
                format!("The river moved to {t}, and the fields of *{name}* turned green."),
                format!("A flood gave the river a new bed through {t}, and *{name}* gained by it."),
                format!(
                    "Water came to {t} when the river changed course, to the good of *{name}*."
                ),
            ];
            self.land_story(event::DISASTER, &[a], to, false, texts, why);
        }
    }

    /// When the move is over, a town it left behind may say so.
    fn tell_dry_town(&mut self, shift: Shift) {
        let Some(civ) = self.realm_at(shift.from) else {
            return;
        };
        let Some((_, town)) = self.town_at(shift.from) else {
            return;
        };
        if !self.land_said(told::RIVER, shift.from + 1, 200) {
            return;
        }
        let name = self.civ(civ).name.clone();
        let texts = vec![
            format!("Wells replaced the river at *{town}*, and *{name}* learned to farm dry land."),
            format!(
                "The old bed at *{town}* filled with reeds, and the people of *{name}* dug canals."
            ),
            format!("*{town}* in *{name}* made peace with the loss of its river."),
        ];
        self.land_story(
            event::DISASTER,
            &[civ],
            shift.from,
            false,
            texts,
            "the river had moved away",
        );
    }

    // 227: deltas that grow.

    fn build_deltas(&mut self) {
        let (sea, era) = (self.landscape.sea, self.climate.era);
        let growing = matches!(era, climate_era::MILD | climate_era::WARM) && sea < 1.2;
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            if !self.world.regions[slot].coast {
                continue;
            }
            let silty = self.landscape.flow[slot] > 0.5;
            let before = self.landscape.delta[slot];
            let now = if silty && growing {
                (before + 0.0016).min(0.24)
            } else if !silty || sea > 1.6 {
                (before - 0.002).max(0.0)
            } else {
                before
            };
            self.landscape.delta[slot] = now;
            for mark in [0.08, 0.16, 0.24] {
                if before < mark && now >= mark {
                    self.tell_delta(region, mark >= 0.16);
                }
            }
        }
    }

    fn tell_delta(&mut self, region: u16, big: bool) {
        let Some(civ) = self.realm_at(region) else {
            return;
        };
        if !self.land_said(told::DELTA, region, 250) {
            return;
        }
        let name = self.civ(civ).name.clone();
        let place = self.region_name(region).to_owned();
        let texts = match self.town_at(region) {
            Some((_, town)) if big => vec![
                format!("Silt built a wide delta below *{town}*, and *{name}* sowed the new land."),
                format!(
                    "The delta below *{town}* grew a mile into the sea, and the town grew with it."
                ),
                format!("Rich mud from the river fed the people of *{town}* in *{name}*."),
            ],
            _ => vec![
                format!("The river built new land at {place}, and *{name}* put it under the plow."),
                format!("Fishermen of *{name}* became farmers on the growing delta at {place}."),
                format!("Every flood laid more silt at {place}, and *{name}* gained fields."),
            ],
        };
        self.land_story(
            event::ECONOMY,
            &[civ],
            region,
            false,
            texts,
            "silt gathered at the river mouth",
        );
    }

    // 228: lakes that dry up.

    fn change_lakes(&mut self) {
        let hot = self.climate.temperature - 0.3;
        for index in 0..self.landscape.lakes.len() {
            let lake = &self.landscape.lakes[index];
            let dry_shore = lake.shore.iter().any(|&r| self.drought[r as usize] >= 4);
            let level = if hot > 0.0 || dry_shore {
                lake.level - 0.03 * hot.max(0.1)
            } else {
                lake.level + 0.02
            }
            .clamp(0.0, 1.0);
            let phase = match (lake.phase, level) {
                (0, l) if l < 0.55 => 1,
                (1, l) if l < 0.2 => 2,
                (2, l) if l > 0.3 => 1,
                (1, l) if l > 0.7 => 0,
                (p, _) => p,
            };
            let before = lake.phase;
            let shore = lake.shore.clone();
            let lake = &mut self.landscape.lakes[index];
            lake.level = level;
            lake.phase = phase;
            for r in shore {
                self.landscape.thirst[r as usize] = 0.2 * (1.0 - level);
            }
            if phase != before {
                self.tell_lake(index, before, phase);
            }
        }
    }

    fn tell_lake(&mut self, index: usize, before: u8, phase: u8) {
        let lake = &self.landscape.lakes[index];
        let name = lake.name.clone();
        let owners: Vec<u16> = lake
            .shore
            .iter()
            .filter_map(|&r| self.realm_at(r))
            .collect::<BTreeSet<u16>>()
            .into_iter()
            .take(2)
            .collect();
        let Some(&first) = owners.first() else {
            return;
        };
        let Some(&region) = self.landscape.lakes[index]
            .shore
            .iter()
            .find(|&&r| self.owner[r as usize] == first)
        else {
            return;
        };
        if !self.land_said(told::LAKE, index as u16 + 1, 80) {
            return;
        }
        let civ = self.civ(first).name.clone();
        let (texts, why) = match (before, phase) {
            (_, 2) => (
                vec![
                    format!(
                        "{name} dried up, and the shore towns of *{civ}* lost their fish and water."
                    ),
                    format!("The bed of {name} lay bare, and *{civ}* moved its villages away."),
                    format!("Dust blew over the cracked bed of {name}, once the pride of *{civ}*."),
                ],
                "a long dry age emptied the lake",
            ),
            (_, 1) if before == 0 => (
                vec![
                    format!(
                        "{name} shrank in the heat, and fishermen of *{civ}* walked far to the water."
                    ),
                    format!("The shore of {name} drew back, and *{civ}* dug wells."),
                    format!(
                        "Reeds grew where {name} once stood, and the harvest of *{civ}* thinned."
                    ),
                ],
                "a long dry age shrank the lake",
            ),
            _ => (
                vec![
                    format!("Rain filled {name} again, and the shore of *{civ}* grew green."),
                    format!(
                        "{name} rose with the wet years, and fishing boats came back for *{civ}*."
                    ),
                    format!("Water returned to {name}, and the villages of *{civ}* took heart."),
                ],
                "the rains came back",
            ),
        };
        self.land_story(event::DISASTER, &owners, region, false, texts, why);
    }

    // 242 and 230: the sea rises over land bridges and low islands.

    fn flood_bridges(&mut self) {
        let sea = self.landscape.sea;
        for index in 0..self.landscape.bridges.len() {
            let (region, at) = {
                let b = &self.landscape.bridges[index];
                (b.region, b.drowns_at)
            };
            let was = self.marked(region, DROWNED);
            let now = if was { sea > at - 0.15 } else { sea > at };
            if now != was {
                self.mark(region, DROWNED, now);
                self.tell_bridge(index, now);
            }
        }
        for region in 1..self.owner.len() as u16 {
            if self.sinking(region) > 0.35 {
                self.tell_sinking(region);
            }
        }
    }

    /// How far a low island has gone under, 0 to 1.
    fn sinking(&self, region: u16) -> f64 {
        let m = self.landscape.marks[region as usize];
        if m & LOW != 0 && m & ISLAND != 0 {
            ((self.landscape.sea - 0.6) / 2.0).clamp(0.0, 1.0)
        } else {
            0.0
        }
    }

    fn tell_sinking(&mut self, region: u16) {
        let Some(civ) = self.realm_at(region) else {
            return;
        };
        if !self.land_said(told::SINK, region, 400) {
            return;
        }
        let name = self.civ(civ).name.clone();
        let place = self.region_name(region).to_owned();
        let texts = vec![
            format!(
                "The sea crept over the low fields of {place}, and *{name}* lost its best land."
            ),
            format!(
                "Salt water spoiled the wells of {place}, and the people of *{name}* looked for boats."
            ),
            format!(
                "Each year the tide reached further into {place}, and *{name}* feared for the island."
            ),
        ];
        self.land_story(
            event::DISASTER,
            &[civ],
            region,
            false,
            texts,
            "the sea level kept rising",
        );
    }

    fn tell_bridge(&mut self, index: usize, drowned: bool) {
        let bridge = &self.landscape.bridges[index];
        let region = bridge.region;
        let mut owners: Vec<u16> = Vec::new();
        for side in &bridge.sides {
            let first = side.iter().find_map(|&r| self.realm_at(r));
            if let Some(owner) = first.filter(|o| !owners.contains(o)) {
                owners.push(owner);
            }
        }
        if let Some(owner) = self.realm_at(region).filter(|o| !owners.contains(o)) {
            owners.insert(0, owner);
        }
        owners.truncate(2);
        let Some(&a) = owners.first() else {
            return;
        };
        if !self.land_said(told::BRIDGE, region, 100) {
            return;
        }
        let place = self.region_name(region).to_owned();
        let one = self.civ(a).name.clone();
        let two = owners.get(1).map(|&b| self.civ(b).name.clone());
        let (texts, why) = match (drowned, two) {
            (true, Some(two)) => (
                vec![
                    format!(
                        "The sea rose over the neck of land at {place}, and *{one}* was cut off from *{two}*."
                    ),
                    format!(
                        "Waves covered the land bridge at {place}, and *{one}* could no longer march on *{two}*."
                    ),
                    format!(
                        "The isthmus at {place} went under, and *{one}* and *{two}* were parted."
                    ),
                ],
                "the warm age raised the sea",
            ),
            (true, None) => (
                vec![
                    format!(
                        "The sea rose over the neck of land at {place}, and *{one}* was cut in two."
                    ),
                    format!(
                        "The land bridge at {place} drowned, and *{one}* needed ships to cross it."
                    ),
                    format!(
                        "High tides took the isthmus at {place}, and the road of *{one}* ended in water."
                    ),
                ],
                "the warm age raised the sea",
            ),
            (false, Some(two)) => (
                vec![
                    format!(
                        "The land bridge at {place} rose from the water, and *{one}* met *{two}* on foot."
                    ),
                    format!(
                        "As the sea fell, a road of mud and grass joined *{one}* to *{two}* at {place}."
                    ),
                    format!(
                        "The isthmus at {place} dried, and armies of *{one}* and *{two}* could march across."
                    ),
                ],
                "the cold age lowered the sea",
            ),
            (false, None) => (
                vec![
                    format!(
                        "The land bridge at {place} rose from the sea, and *{one}* was whole again."
                    ),
                    format!(
                        "The sea fell back from {place}, and *{one}* walked dry between its halves."
                    ),
                    format!(
                        "The neck of land at {place} showed again, and *{one}* rebuilt its road."
                    ),
                ],
                "the cold age lowered the sea",
            ),
        };
        self.land_story(event::DISASTER, &owners, region, false, texts, why);
    }

    /// Whether a drowned land bridge cuts the attacker off from the side the region lies on.
    fn cut_off(&self, region: u16, attacker: u16) -> bool {
        self.landscape.bridges.iter().any(|b| {
            self.marked(b.region, DROWNED)
                && b.sides
                    .iter()
                    .find(|side| side.binary_search(&region).is_ok())
                    .is_some_and(|side| side.iter().all(|&r| self.owner[r as usize] != attacker))
        })
    }

    // 236: glaciers that carve valleys.

    fn grow_glaciers(&mut self) {
        let aim = match self.climate.era {
            climate_era::ICE_AGE => 1.0,
            climate_era::COLD => 0.55,
            climate_era::MILD => 0.1,
            _ => 0.0,
        };
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            if self.landscape.melt[slot] > 0.0 {
                self.landscape.melt[slot] = (self.landscape.melt[slot] - 0.02).max(0.0);
            }
            if !self.marked(region, GLACIER) {
                continue;
            }
            let lat = latitude(f64::from(self.world.regions[slot].y));
            let target = aim * (0.35 + 0.65 * lat).min(1.0);
            let ice = self.landscape.ice[slot];
            let ice = (ice + (target - ice).clamp(-0.03, 0.012)).clamp(0.0, 1.0);
            self.landscape.ice[slot] = ice;
            if ice > 0.75 && !self.marked(region, ADVANCED) {
                self.mark(region, ADVANCED, true);
                self.tell_glacier(region, true);
            } else if ice < 0.35 && self.marked(region, ADVANCED) {
                self.mark(region, ADVANCED, false);
                for n in self.world.regions[slot].neighbors.clone() {
                    self.landscape.melt[n as usize] = 1.0;
                }
                self.tell_glacier(region, false);
            }
        }
    }

    fn tell_glacier(&mut self, region: u16, advance: bool) {
        let Some(civ) = self.nearest_realm(region, 70.0) else {
            return;
        };
        if !self.land_said(told::GLACIER, region, 300) {
            return;
        }
        let name = self.civ(civ).name.clone();
        let place = self.region_name(region).to_owned();
        let peak = self
            .landscape
            .peaks
            .iter()
            .find(|p| p.region == region)
            .map_or(place.clone(), |p| p.name.clone());
        let (texts, why) = if advance {
            (
                vec![
                    format!(
                        "The ice crept down from {peak} and shut the high passes of {place} to *{name}*."
                    ),
                    format!(
                        "A glacier ground out of the hills at {place}, and *{name}* lost its summer pastures."
                    ),
                    format!(
                        "Snow stopped melting at {place}, and *{name}* gave up the upper valleys."
                    ),
                ],
                "the cold age fed the glaciers",
            )
        } else {
            (
                vec![
                    format!(
                        "The glacier of {place} drew back and left a green valley to *{name}*."
                    ),
                    format!(
                        "Meltwater from {peak} filled the streams of *{name}*, and farms followed."
                    ),
                    format!(
                        "The ice left the hills at {place}, and settlers of *{name}* took the soil."
                    ),
                ],
                "the ice melted as the world warmed",
            )
        };
        self.land_story(event::DISASTER, &[civ], region, false, texts, why);
    }

    /// The nearest living realm to a region, within a distance. Ties go to the lowest id.
    fn nearest_realm(&self, region: u16, within: f64) -> Option<u16> {
        if let Some(owner) = self.realm_at(region) {
            return Some(owner);
        }
        let mut best: Option<(f64, u16)> = None;
        for id in self.realms() {
            let d = self.distance(self.civ(id).home, region);
            if d <= within && best.is_none_or(|(least, _)| d < least) {
                best = Some((d, id));
            }
        }
        best.map(|(_, id)| id)
    }

    // 239: oases that decide desert routes.

    fn dry_oases(&mut self) {
        let hot = self.climate.temperature > 0.7;
        for index in 0..self.landscape.oases.len() {
            let (region, back) = self.landscape.oases[index];
            let dry = self.marked(region, DRY);
            if !dry {
                let thirsty = hot || self.drought[region as usize] >= 6;
                if thirsty && self.dice.landscape.chance(0.012) {
                    let years = self.dice.landscape.between(40, 120);
                    self.landscape.oases[index].1 = self.year + years;
                    self.mark(region, DRY, true);
                    self.shut_caravans(region);
                }
            } else if self.year >= back {
                self.mark(region, DRY, false);
                self.tell_oasis(region, false, &[]);
            }
        }
    }

    /// A failed well closes the caravan roads that ran past it.
    fn shut_caravans(&mut self, oasis: u16) {
        let spot = &self.world.regions[oasis as usize];
        let (ox, oy) = (f64::from(spot.x), f64::from(spot.y));
        let mut shut: Vec<u16> = Vec::new();
        for route in &self.routes.routes {
            if route.closed_year.is_some() || route.kind != route_kind::CARAVAN {
                continue;
            }
            let passes = route.points.chunks(2).any(|p| {
                let (dx, dy) = (across(ox, f64::from(p[0])), f64::from(p[1]) - oy);
                dx * dx + dy * dy < 30.0 * 30.0
            });
            if passes {
                shut.push(route.id);
            }
        }
        let mut civs: Vec<u16> = Vec::new();
        for &id in &shut {
            let route = &self.routes.routes[id as usize];
            let owner = self.settlements[route.from as usize].civ;
            if self.is_alive(owner) && !civs.contains(&owner) {
                civs.push(owner);
            }
            self.shut_route(id);
        }
        civs.truncate(2);
        if !shut.is_empty() {
            self.tell_oasis(oasis, true, &civs);
        }
    }

    fn tell_oasis(&mut self, region: u16, failed: bool, caravans: &[u16]) {
        let civs: Vec<u16> = if caravans.is_empty() {
            self.realm_at(region).into_iter().collect()
        } else {
            caravans.to_vec()
        };
        let Some(&first) = civs.first() else {
            return;
        };
        if !self.land_said(told::OASIS, region, 100) {
            return;
        }
        let name = self.civ(first).name.clone();
        let place = self.region_name(region).to_owned();
        let (texts, why) = if failed {
            (
                vec![
                    format!(
                        "The wells at {place} failed, and caravans of *{name}* stopped crossing the desert."
                    ),
                    format!("With the oasis at {place} dry, *{name}* closed its desert road."),
                    format!(
                        "No water was left at {place}, and the road of *{name}* through the sand went silent."
                    ),
                ],
                "the oasis ran dry",
            )
        } else {
            (
                vec![
                    format!(
                        "Water came back to the wells at {place}, and the caravans of *{name}* returned."
                    ),
                    format!(
                        "The oasis at {place} bloomed again, and *{name}* reopened its desert road."
                    ),
                    format!(
                        "Palms grew again at {place}, and traders of *{name}* crossed the sand once more."
                    ),
                ],
                "the wells filled again",
            )
        };
        self.land_story(event::ECONOMY, &civs, region, false, texts, why);
    }

    /// Whether a caravan could cross the land between two spots: a stretch of desert needs an
    /// oasis along the way.
    pub fn desert_crossing_ok(&self, from: (u16, u16), to: (u16, u16)) -> bool {
        let (ax, ay) = (f64::from(from.0), f64::from(from.1));
        let dx = across(ax, f64::from(to.0));
        let dy = f64::from(to.1) - ay;
        let steps = ((dx * dx + dy * dy).sqrt() / 6.0).ceil().max(1.0) as usize;
        let mut desert = 0;
        for i in 0..=steps {
            let t = i as f64 / steps as f64;
            let x = (ax + dx * t).rem_euclid(f64::from(WIDTH)) as usize;
            let y = (ay + dy * t).clamp(0.0, 539.0) as usize;
            desert += usize::from(self.world.biome[y * WIDTH as usize + x] == biome::DESERT);
        }
        if (desert as f64) < 0.3 * (steps + 1) as f64 {
            return true;
        }
        self.landscape.oases.iter().any(|&(region, _)| {
            if self.marked(region, DRY) {
                return false;
            }
            let spot = &self.world.regions[region as usize];
            let (ox, oy) = (across(ax, f64::from(spot.x)), f64::from(spot.y) - ay);
            let along = ((ox * dx + oy * dy) / (dx * dx + dy * dy).max(1.0)).clamp(0.0, 1.0);
            let (px, py) = (ox - dx * along, oy - dy * along);
            px * px + py * py < 35.0 * 35.0
        })
    }

    // 241: volcanic soil.

    fn settle_ash(&mut self) {
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            let ashed = self.ash_years_left(region) > 0;
            let was = self.landscape.ashed[slot];
            if ashed == was {
                continue;
            }
            self.landscape.ashed[slot] = ashed;
            if was && !ashed {
                let soil = (self.landscape.soil[slot] + 0.04).min(0.2);
                self.landscape.soil[slot] = soil;
                if soil > 0.1 {
                    self.tell_soil(region);
                }
            }
        }
    }

    fn tell_soil(&mut self, region: u16) {
        let Some(civ) = self.realm_at(region) else {
            return;
        };
        if self.people[region as usize] < 600.0 || !self.land_said(told::SOIL, region, 200) {
            return;
        }
        let name = self.civ(civ).name.clone();
        let place = self.region_name(region).to_owned();
        let volcano = self
            .volcano_names()
            .into_iter()
            .min_by(|a, b| {
                self.distance(a.0, region)
                    .total_cmp(&self.distance(b.0, region))
                    .then(a.0.cmp(&b.0))
            })
            .map_or_else(|| "the mountain".to_owned(), |(_, n)| n);
        let texts = vec![
            format!(
                "Farmers of *{name}* returned to {place}, where ash from {volcano} had made the soil black and rich."
            ),
            format!("Harvests doubled at {place}, and *{name}* thanked the fire of {volcano}."),
            format!(
                "The ash of {volcano} fed the vines of {place}, and *{name}* settled it densely."
            ),
        ];
        self.land_story(
            event::ECONOMY,
            &[civ],
            region,
            false,
            texts,
            "volcanic ash made the soil rich",
        );
    }

    // 235: hot springs.

    fn visit_springs(&mut self) {
        if self.year % 7 != 0 {
            return;
        }
        for region in 1..self.owner.len() as u16 {
            if !self.marked(region, SPRING) {
                continue;
            }
            let Some(civ) = self.realm_at(region) else {
                continue;
            };
            let Some((_, town)) = self.town_at(region) else {
                continue;
            };
            let place = self.region_name(region).to_owned();
            let name = self.civ(civ).name.clone();
            let level = self.civ(civ).age;
            if level < age::ANCIENT {
                continue;
            }
            let welcomed = self.landscape.told.contains_key(&(told::SPRING, region));
            if !welcomed && self.land_said(told::SPRING, region, 100_000) {
                let texts = vec![
                    format!(
                        "Pilgrims and bathers came to the hot springs by *{town}*, and the town grew around them."
                    ),
                    format!(
                        "The hot springs of {place} drew the sick from all over *{name}*, and *{town}* swelled."
                    ),
                    format!(
                        "*{town}* in *{name}* built baths over the hot springs, and traders came with the bathers."
                    ),
                ];
                self.land_story(
                    event::ECONOMY,
                    &[civ],
                    region,
                    false,
                    texts,
                    "hot water came out of the ground",
                );
            } else if welcomed && level >= age::MODERN && self.land_said(told::SPA, region, 100_000)
            {
                let texts = vec![
                    format!(
                        "Hotels rose around the hot springs of *{town}*, and *{name}* sold the waters abroad."
                    ),
                    format!(
                        "*{town}* in *{name}* became a spa, and sick and rich came for the springs."
                    ),
                    format!("Trains brought bathers to the springs by *{town}*, and it prospered."),
                ];
                self.land_story(
                    event::ECONOMY,
                    &[civ],
                    region,
                    false,
                    texts,
                    "hot water came out of the ground",
                );
            }
        }
    }

    // 790: salt that gathers in irrigated dry fields.

    fn salinize_fields(&mut self) {
        let hot = self.climate.temperature > 0.4;
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            let (dry, near_water) = {
                let land = &self.world.regions[slot];
                let near_water = self.landscape.flow[slot] > 0.5
                    || land
                        .neighbors
                        .iter()
                        .any(|&n| self.landscape.flow[n as usize] > 0.5);
                (
                    matches!(land.biome, biome::DESERT | biome::STEPPE),
                    near_water,
                )
            };
            let watered = dry
                && near_water
                && self.realm_at(region).is_some()
                && self.town_at(region).is_some();
            if watered {
                self.landscape.watered[slot] = self.landscape.watered[slot].saturating_add(5);
                if self.landscape.watered[slot] >= SALT_AFTER {
                    let gain = if hot { 0.006 } else { 0.004 };
                    self.landscape.salt[slot] = (self.landscape.salt[slot] + gain).min(0.8);
                }
            } else {
                self.landscape.watered[slot] = self.landscape.watered[slot].saturating_sub(5);
            }
            if self.landscape.salt[slot] >= SALT_TOLD && self.land_said(told::SALT, region, 100_000)
            {
                self.tell_salt(region);
            }
        }
    }

    fn tell_salt(&mut self, region: u16) {
        let Some(civ) = self.realm_at(region) else {
            return;
        };
        let name = self.civ(civ).name.clone();
        let place = self.region_name(region).to_owned();
        let texts = vec![
            format!(
                "Salt crept into the irrigated fields of {place}, and the harvests of *{name}* grew thin."
            ),
            format!(
                "Years of canal water left salt in the soil at {place}, and *{name}* lost fields."
            ),
            format!("The fields of *{name}* at {place} turned white with salt, and harvests fell."),
        ];
        self.land_story(
            event::DISASTER,
            &[civ],
            region,
            false,
            texts,
            "irrigation left salt in the soil",
        );
    }

    // 243: harbors that fill with sand.

    fn silt_harbors(&mut self) {
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            if !self.world.regions[slot].coast {
                continue;
            }
            let Some((_, town)) = self.town_at(region) else {
                if self.landscape.silt[slot] > 0.0 {
                    self.landscape.silt[slot] = 0.0;
                    self.mark(region, SILTED | NEWPORT, false);
                }
                continue;
            };
            if self.marked(region, FJORD) {
                continue;
            }
            let m = self.landscape.marks[slot];
            let mut rate = 0.0018;
            if self.world.regions[slot].river {
                rate *= 2.0;
            }
            if m & LOW != 0 {
                rate *= 1.5;
            }
            let silt = (self.landscape.silt[slot] + rate).min(1.0);
            self.landscape.silt[slot] = silt;
            if silt >= 1.0 && m & SILTED == 0 {
                self.silted_harbor(region, &town);
            }
        }
    }

    fn silted_harbor(&mut self, region: u16, town: &str) {
        let Some(civ) = self.realm_at(region) else {
            return;
        };
        let name = self.civ(civ).name.clone();
        // Rich states dredge. Others lose the harbor.
        if self.civ(civ).age >= age::INDUSTRIAL && self.civ(civ).wealth > 25.0 {
            self.landscape.silt[region as usize] = 0.2;
            self.civ_mut(civ).treasury -= 0.05;
            if self.land_said(told::SILT, region, 300) {
                let texts = vec![
                    format!(
                        "Steam dredgers cleared the harbor of *{town}*, and *{name}* paid for it every year."
                    ),
                    format!(
                        "*{name}* dug out the silt of *{town}* once more, and the big ships came back."
                    ),
                    format!("A fleet of dredgers kept the port of *{town}* open for *{name}*."),
                ];
                self.land_story(
                    event::ECONOMY,
                    &[civ],
                    region,
                    false,
                    texts,
                    "river silt kept filling the harbor",
                );
            }
            return;
        }
        self.mark(region, SILTED, true);
        let port = self.new_port_for(region, civ);
        if !self.land_said(told::SILT, region, 300) {
            return;
        }
        let place = port.map(|p| self.region_name(p).to_owned());
        let texts = match place {
            Some(place) => vec![
                format!(
                    "The harbor of *{town}* silted up, and *{name}* moved its trade to {place}."
                ),
                format!(
                    "Ships could no longer reach *{town}*, so *{name}* built a new port at {place}."
                ),
                format!(
                    "Sand closed the harbor of *{town}*, and the merchants of *{name}* went to {place}."
                ),
            ],
            None => vec![
                format!("The harbor of *{town}* silted up, and ships passed *{name}* by."),
                format!("Sand filled the port of *{town}*, and *{name}* had no deep harbor left."),
                format!(
                    "*{town}* in *{name}* lost its harbor to river sand, and trade went elsewhere."
                ),
            ],
        };
        self.land_story(
            event::ECONOMY,
            &[civ],
            region,
            false,
            texts,
            "river sand filled the harbor",
        );
    }

    /// The best free harbor of the same civ near a silted one, if there is one.
    fn new_port_for(&mut self, old: u16, civ: u16) -> Option<u16> {
        let mut near: Vec<u16> = self.world.regions[old as usize].neighbors.clone();
        for n in near.clone() {
            near.extend(self.world.regions[n as usize].neighbors.iter().copied());
        }
        near.sort_unstable();
        near.dedup();
        let best = near
            .into_iter()
            .filter(|&r| {
                r != old
                    && self.owner[r as usize] == civ
                    && self.world.regions[r as usize].coast
                    && !self.marked(r, NEWPORT | SILTED)
                    && !self.world.regions[r as usize].river
            })
            .max_by_key(|&r| {
                (
                    u8::from(self.marked(r, CLIFF | FJORD)),
                    self.people_rounded[r as usize],
                    std::cmp::Reverse(r),
                )
            })?;
        self.mark(best, NEWPORT, true);
        Some(best)
    }

    // 244: land won from the sea.

    fn reclaim_land(&mut self) {
        if self.furthest < age::INDUSTRIAL {
            return;
        }
        let turn = (self.year / 5).rem_euclid(4) as usize;
        for region in (1..self.owner.len()).filter(|r| r % 4 == turn) {
            let region = region as u16;
            if !self.marked(region, LOW) || self.marked(region, RECLAIMED) {
                continue;
            }
            let Some(civ) = self.realm_at(region) else {
                continue;
            };
            let c = self.civ(civ);
            let held = self
                .landscape
                .tally
                .get(civ as usize)
                .map_or(0, |t| t.reclaimed);
            if c.age < age::INDUSTRIAL
                || c.wealth < 25.0
                || held >= 3
                || self.people[region as usize] < 3_000.0
            {
                continue;
            }
            if !self.dice.landscape.chance(0.15) {
                continue;
            }
            self.mark(region, RECLAIMED, true);
            if !self.land_said(told::POLDER, civ, 120) {
                continue;
            }
            let name = self.civ(civ).name.clone();
            let place = self.region_name(region).to_owned();
            let texts = vec![
                format!("*{name}* built dikes around {place} and pumped the marsh dry for farms."),
                format!(
                    "Windmills and sea walls won new fields from the water at {place} for *{name}*."
                ),
                format!("*{name}* drained the shallows at {place}, and the sea wall held."),
            ];
            self.land_story(
                event::ECONOMY,
                &[civ],
                region,
                false,
                texts,
                "it had the money for sea walls",
            );
        }
    }

    // 245, 246, 247: ground that stops an attack.

    /// What the land does to an attack on a region. 1 is neutral.
    pub fn landscape_odds(&self, winner: u16, region: u16) -> f64 {
        let Some(&m) = self.landscape.marks.get(region as usize) else {
            return 1.0;
        };
        let land = &self.world.regions[region as usize];
        let mut odds = 1.0;
        let by_sea = land.coast
            && !land
                .neighbors
                .iter()
                .any(|&n| self.owner[n as usize] == winner);
        if by_sea {
            if m & CLIFF != 0 {
                odds *= 0.72;
            }
            if m & FJORD != 0 {
                odds *= 0.9;
            }
            if m & MANGROVE != 0 {
                odds *= 0.78;
            }
        }
        if m & PLATEAU != 0 {
            odds *= 0.82;
        }
        if self.landscape.ice[region as usize] > 0.6 {
            odds *= 0.88;
        }
        if self.cut_off(region, winner) {
            odds *= 0.6;
        }
        odds
    }

    /// A failed attack may be put down to the land.
    pub fn landscape_repulsed(&mut self, region: u16, winner: u16, loser: u16) {
        let m = self.landscape.marks[region as usize];
        let land = &self.world.regions[region as usize];
        let by_sea = land.coast
            && !land
                .neighbors
                .iter()
                .any(|&n| self.owner[n as usize] == winner);
        let cut = self.cut_off(region, winner);
        let cause = if cut {
            3
        } else if by_sea && m & (CLIFF | FJORD) != 0 {
            0
        } else if by_sea && m & MANGROVE != 0 {
            1
        } else if m & PLATEAU != 0 {
            2
        } else {
            return;
        };
        if !self.dice.landscape.chance(0.3) || !self.land_said(told::REPULSED, loser, 40) {
            return;
        }
        let (w, l) = (self.civ(winner).name.clone(), self.civ(loser).name.clone());
        let place = self.region_name(region).to_owned();
        let (texts, why) = match cause {
            0 => (
                vec![
                    format!("The sea cliffs at {place} turned back the landing of *{w}*."),
                    format!(
                        "Archers of *{l}* shot down from the cliffs at {place}, and *{w}* sailed away."
                    ),
                    format!(
                        "*{w}* found no beach below {place} and lost its landing to the rocks."
                    ),
                ],
                "cliffs left no place to land",
            ),
            1 => (
                vec![
                    format!(
                        "The ships of *{w}* stuck in the mangroves at {place}, and the landing failed."
                    ),
                    format!(
                        "*{w}* could not cross the mud and roots at {place}, and *{l}* held the coast."
                    ),
                    format!("Fever and tangled roots beat the landing of *{w}* at {place}."),
                ],
                "mangrove swamps blocked the shore",
            ),
            2 => (
                vec![
                    format!("*{l}* held the edge of the plateau at {place}, and *{w}* fell back."),
                    format!(
                        "The steep road up to {place} cost *{w}* its best men, and *{l}* held."
                    ),
                    format!("*{w}* could not climb to {place}, and *{l}* kept its highland."),
                ],
                "steep slopes hid the highland",
            ),
            _ => (
                vec![
                    format!(
                        "The sea had cut *{w}* off from {place}, and the attack came to nothing."
                    ),
                    format!(
                        "With the land bridge drowned, *{w}* could not bring its army to {place}."
                    ),
                    format!("*{w}* had no road to {place} once the water rose."),
                ],
                "the sea drowned the land bridge",
            ),
        };
        self.land_story(event::WAR, &[winner, loser], region, false, texts, why);
    }

    // 237: fjord raiders.

    fn raid_from_fjords(&mut self) {
        if self.year % 5 != 0 {
            return;
        }
        for civ in self.realms() {
            if self.civ(civ).age > age::SAIL || self.civ(civ).age < age::ANCIENT {
                continue;
            }
            let held = self
                .landscape
                .tally
                .get(civ as usize)
                .map_or(0, |t| t.fjords);
            if held == 0 || (self.year / 5 + i32::from(civ)) % 3 != 0 {
                continue;
            }
            if !self.dice.landscape.chance(0.1 + 0.1 * self.civ(civ).temper) {
                continue;
            }
            self.raid_from(civ);
        }
    }

    fn raid_from(&mut self, civ: u16) {
        let homes: Vec<u16> = self
            .regions_of(civ)
            .into_iter()
            .filter(|&r| self.marked(r, FJORD))
            .collect();
        if homes.is_empty() {
            return;
        }
        let home = *self.dice.landscape.pick(&homes);
        let land = &self.world.regions[home as usize];
        let mut reach: Vec<u16> = land.sea_links.clone();
        reach.extend(land.neighbors.iter().copied());
        reach.sort_unstable();
        reach.dedup();
        let mut targets: Vec<u16> = Vec::new();
        for target in reach {
            let victim = self.owner[target as usize];
            if victim != 0
                && victim != civ
                && self.world.regions[target as usize].coast
                && self.civ(victim).stage != stage::TRIBE
                && self.status_between(civ, victim) != status::ALLIED
            {
                targets.push(target);
            }
        }
        if targets.is_empty() {
            return;
        }
        let target = *self.dice.landscape.pick(&targets);
        let victim = self.owner[target as usize];
        let slot = target as usize;
        self.ruin[slot] = (self.ruin[slot] + 0.1).min(0.8);
        self.people[slot] *= 0.97;
        self.civ_mut(civ).treasury += 0.1;
        if !self.land_said(told::RAID, civ, 150) {
            return;
        }
        let (r, v) = (self.civ(civ).name.clone(), self.civ(victim).name.clone());
        let (from, to) = (
            self.region_name(home).to_owned(),
            self.region_name(target).to_owned(),
        );
        let texts = vec![
            format!("Longships from the fjords of {from} burned the coast at {to} in *{v}*."),
            format!("Raiders of *{r}* came out of the fjords of {from} and plundered {to}."),
            format!("*{v}* lost the harbor town at {to} to sea raiders from the fjords of *{r}*."),
        ];
        self.land_story(
            event::WAR,
            &[civ, victim],
            target,
            false,
            texts,
            "fjord harbors hid the ships",
        );
    }

    // 246: plateaus with lonely kingdoms.

    /// A realm on a high plateau that has fallen behind the world is told as a lonely kingdom.
    fn find_lonely_kingdoms(&mut self) {
        let best = self
            .realms()
            .into_iter()
            .map(|id| self.civ(id).knowledge)
            .fold(0.0, f64::max);
        for civ in self.realms() {
            let high = self
                .landscape
                .tally
                .get(civ as usize)
                .is_some_and(|t| t.plateau);
            let c = self.civ(civ);
            if !high || c.age < age::ANCIENT || c.knowledge + 0.6 > best {
                continue;
            }
            let (name, home) = (c.name.clone(), c.home);
            if !self.land_said(told::LONELY, civ, 700) {
                continue;
            }
            let place = self.region_name(home).to_owned();
            let texts = vec![
                format!(
                    "The high country of {place} kept *{name}* safe and poor, with few roads and few ideas."
                ),
                format!(
                    "Few traders climbed to *{name}* on its plateau, and its learning fell behind."
                ),
                format!(
                    "*{name}* ruled its lonely plateau at {place}, hard to conquer and slow to change."
                ),
            ];
            self.land_story(
                event::CULTURE,
                &[civ],
                home,
                false,
                texts,
                "steep roads kept traders away",
            );
        }
    }

    // 249: named mountains.

    fn climb_peaks(&mut self) {
        if self.furthest < age::SAIL {
            return;
        }
        for index in 0..self.landscape.peaks.len() {
            let (region, surveyed, climbed, metres) = {
                let p = &self.landscape.peaks[index];
                (p.region, p.surveyed, p.climbed, p.metres)
            };
            if climbed != 0 {
                continue;
            }
            if !surveyed {
                let Some(civ) = self.nearest_realm(region, 150.0) else {
                    continue;
                };
                if self.civ(civ).age < age::SAIL || !self.dice.landscape.chance(0.02) {
                    continue;
                }
                if !self.land_said(told::PEAK, region, 5) {
                    continue;
                }
                self.landscape.peaks[index].surveyed = true;
                self.tell_survey(index, civ);
                continue;
            }
            let need = if metres >= 7_000 {
                age::MODERN
            } else {
                age::INDUSTRIAL
            };
            let Some(civ) = self.nearest_realm(region, 150.0) else {
                continue;
            };
            if self.civ(civ).age < need || !self.dice.landscape.chance(0.012) {
                continue;
            }
            if !self.land_said(told::PEAK, region, 5) {
                continue;
            }
            self.landscape.peaks[index].climbed = self.year;
            self.tell_ascent(index, civ);
        }
    }

    fn tell_survey(&mut self, index: usize, civ: u16) {
        let (name, region, height) = {
            let p = &self.landscape.peaks[index];
            (p.name.clone(), p.region, meters(p.metres))
        };
        let tallest = index == 0;
        let c = self.civ(civ).name.clone();
        let texts = if tallest {
            vec![
                format!(
                    "Surveyors of *{c}* measured {name} at {height} meters, the highest peak known."
                ),
                format!("*{c}* named {name} the roof of the world, {height} meters high."),
                format!(
                    "Mapmakers of *{c}* put {name} at {height} meters, higher than any other mountain."
                ),
            ]
        } else {
            vec![
                format!("Surveyors of *{c}* measured {name} at {height} meters."),
                format!("*{c}* charted {name} and found it {height} meters high."),
                format!("The mapmakers of *{c}* gave {name} a height of {height} meters."),
            ]
        };
        self.land_story(
            event::EXPLORATION,
            &[civ],
            region,
            false,
            texts,
            "mapmakers reached the mountains",
        );
    }

    fn tell_ascent(&mut self, index: usize, civ: u16) {
        let (name, region, height) = {
            let p = &self.landscape.peaks[index];
            (p.name.clone(), p.region, meters(p.metres))
        };
        let c = self.civ(civ).name.clone();
        let texts = vec![
            format!(
                "Climbers of *{c}* stood on {name}, {height} meters up, the first people ever there."
            ),
            format!("A party from *{c}* reached the top of {name} at {height} meters."),
            format!(
                "*{c}* planted its flag on {name}, {height} meters high, after a dozen failed tries."
            ),
        ];
        let id = self.land_story(
            event::EXPLORATION,
            &[civ],
            region,
            index == 0,
            texts,
            "climbing gear had come at last",
        );
        if index == 0 && id != 0 {
            self.mark_epoch(id);
        }
        self.landscape.boost.insert(civ, self.year + 30);
    }

    // ---- Counting and effects ----

    fn count_landscape(&mut self) {
        let mut tally = std::mem::take(&mut self.landscape.tally);
        tally.clear();
        tally.resize(self.civs.len(), Tally::default());
        for region in 1..self.owner.len() {
            let owner = self.owner[region] as usize;
            if owner == 0 {
                continue;
            }
            let m = self.landscape.marks[region];
            let t = &mut tally[owner];
            t.springs += u8::from(m & SPRING != 0);
            t.oases += u8::from(m & OASIS != 0 && m & DRY == 0);
            t.ports += u8::from(m & NEWPORT != 0);
            t.silted += u8::from(m & SILTED != 0);
            t.reclaimed += u8::from(m & RECLAIMED != 0);
            t.fjords += u8::from(m & FJORD != 0);
        }
        for peak in &self.landscape.peaks {
            let owner = self.owner[peak.region as usize] as usize;
            if owner != 0 && peak.climbed != 0 {
                tally[owner].peaks += 1;
            }
        }
        for &id in &self.alive {
            let home = self.civ(id).home;
            tally[id as usize].plateau = self.marked(home, PLATEAU);
        }
        for bridge in &self.landscape.bridges {
            if !self.marked(bridge.region, DROWNED) {
                continue;
            }
            let mut owners: BTreeMap<u16, u8> = BTreeMap::new();
            for side in &bridge.sides {
                let here: BTreeSet<u16> = side
                    .iter()
                    .map(|&r| self.owner[r as usize])
                    .filter(|&o| o != 0)
                    .collect();
                for o in here {
                    *owners.entry(o).or_default() += 1;
                }
            }
            for (o, count) in owners {
                tally[o as usize].cut |= count >= 2;
            }
        }
        self.landscape.tally = tally;
    }

    /// Springs, oases, ports and polders pay. Silt and cut land cost. Fjords and plateaus shape a
    /// people.
    pub fn landscape_effect(&self, civ: u16) -> Effect {
        let Some(t) = self.landscape.tally.get(civ as usize) else {
            return Effect::NONE;
        };
        let c = self.civ(civ);
        let mut e = Effect::NONE;
        e.wealth *= 1.0
            + 0.015 * f64::from(t.springs.min(2))
            + 0.015 * f64::from(t.oases.min(2))
            + 0.015 * f64::from(t.ports.min(2))
            + 0.012 * f64::from(t.reclaimed.min(3))
            - 0.02 * f64::from(t.silted.saturating_sub(t.ports).min(3));
        if t.peaks > 0 && c.age >= age::INFORMATION {
            e.wealth *= 1.01;
        }
        if t.fjords > 0 && c.age <= age::SAIL {
            e.temper += 0.03;
            e.arms *= 1.03;
        }
        if t.plateau && c.stage > stage::TRIBE {
            e.learning *= 0.94;
            e.stability += 0.015;
        }
        if t.cut {
            e.stability -= 0.03;
            e.governs *= 0.95;
        }
        if self
            .landscape
            .boost
            .get(&civ)
            .is_some_and(|&until| until > self.year)
        {
            e.learning *= 1.03;
        }
        e
    }

    /// What the land does to what a region feeds.
    pub fn landscape_food(&self, region: u16) -> f64 {
        let s = &self.landscape;
        let slot = region as usize;
        let Some(&m) = s.marks.get(slot) else {
            return 1.0;
        };
        let mut food = 1.0 + 0.08 * s.flow[slot] + s.delta[slot] + s.soil[slot];
        food *= 1.0 + 0.08 * s.melt[slot];
        food *= 1.0 - s.thirst[slot];
        food *= 1.0 - 0.25 * s.salt[slot];
        food *= 1.0 - 0.2 * s.ice[slot];
        if m & SPRING != 0 {
            food *= 1.03;
        }
        if m & MANGROVE != 0 {
            food *= 1.05;
        }
        if m & FJORD != 0 {
            food *= 1.04;
        }
        if m & OASIS != 0 {
            food *= if m & DRY != 0 { 0.9 } else { 1.3 };
        }
        if m & SILTED != 0 && m & NEWPORT == 0 {
            food *= 0.97;
        }
        if m & DROWNED != 0 {
            food *= 0.35;
        }
        food *= 1.0 - 0.3 * self.sinking(region);
        if m & RECLAIMED != 0 {
            food *= if self.has_state(region, land_state::FLOODED) {
                2.6
            } else {
                1.1
            };
        }
        food
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    fn history(seed: u32) -> History {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(seed, Stream::Terrain), &mut namer);
        History::new(seed, world, namer)
    }

    #[test]
    fn probe() {
        for seed in 1..=6 {
            let h = history(seed);
            let l = &h.landscape;
            let count = |bit: u16| l.marks.iter().filter(|&&m| m & bit != 0).count();
            println!(
                "seed {seed}: regions {} cliff {} mangrove {} plateau {} fjord {} low {} spring {} island {} glacier {} oases {} peaks {} bridges {} lakes {}",
                h.owner.len() - 1,
                count(CLIFF),
                count(MANGROVE),
                count(PLATEAU),
                count(FJORD),
                count(LOW),
                count(SPRING),
                count(ISLAND),
                count(GLACIER),
                l.oases.len(),
                l.peaks.len(),
                l.bridges.len(),
                l.lakes.len()
            );
            let soil = l.soil.iter().filter(|&&x| x > 0.0).count();
            let isl_low = l
                .marks
                .iter()
                .filter(|&&m| m & ISLAND != 0 && m & LOW != 0)
                .count();
            println!(
                "  soil regions {soil}, low islands {isl_low}, peaks {:?}",
                l.peaks
                    .iter()
                    .map(|p| (&p.name, p.metres))
                    .collect::<Vec<_>>()
            );
        }
    }
}
