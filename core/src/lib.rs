//! World history simulation. Owns all state and knows nothing about browsers.

mod blocs;
mod campaigns;
mod climate;
pub mod contract;
mod customs;
mod diplomacy;
mod disasters;
mod dynasty;
mod economy;
mod effects;
mod envoys;
mod exiles;
mod faith;
mod folk;
mod genius;
mod gods;
mod hash;
mod history;
mod landscape;
mod learning;
mod livelihood;
mod memory;
mod minds;
mod names;
mod noise;
mod nomads;
mod people;
mod plates;
mod politics;
mod realms;
mod records;
mod rng;
mod routes;
mod scheduler;
mod space;
mod story;
mod unrest;
mod voyages;
mod war;
mod warfare;
mod works;
mod worldgen;

use contract::{CONTRACT_VERSION, HEIGHT, RegionInfo, START_YEAR, WIDTH, WorldInfo, WorldSettings};
use hash::StateHasher;
use history::History;
use names::Namer;
use rng::{Rng, Stream};
use wasm_bindgen::prelude::*;
use worldgen::World;

#[wasm_bindgen]
pub struct Sim {
    seed: u32,
    /// The seed of history when it differs from the map's (1114), else None.
    history_seed: Option<u32>,
    name: String,
    history: History,
    retries: u32,
}

/// How many other variations of a world are tried when one fails the checks.
const MAX_RETRIES: u32 = 8;

/// A world that passed the checks, with the namer that made its names.
struct Built {
    world: World,
    namer: Namer,
    name: String,
    retries: u32,
}

/// Makes the world for a seed and settings. Variation 0 is the plain one. If it fails the
/// checks, variation 1 uses another seed for the terrain and the names, and so on. If none of
/// them passes, the one with the most livable land is used.
fn build(seed: u32, settings: &WorldSettings) -> Built {
    let mut best: Option<(f64, Built)> = None;
    for retries in 0..=MAX_RETRIES {
        let variant = seed.wrapping_add(retries.wrapping_mul(0x9E37_79B1));
        let mut namer = Namer::new(Rng::new(variant, Stream::Names));
        let name = namer.world();
        let world = World::generate_with(
            &mut Rng::new(variant, Stream::Terrain),
            &mut namer,
            settings,
        );
        let passed = world.problem().is_none();
        let livable = world.livable();
        let built = Built {
            world,
            namer,
            name,
            retries,
        };
        if passed {
            return built;
        }
        if best.as_ref().is_none_or(|(most, _)| livable > *most) {
            best = Some((livable, built));
        }
    }
    best.expect("nine tries were made").1
}

#[wasm_bindgen]
impl Sim {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Sim {
        Sim::with_settings(seed, "{}")
    }

    /// `settings` is a `WorldSettings` as JSON. Anything unreadable means the defaults.
    pub fn with_settings(seed: u32, settings: &str) -> Sim {
        let settings = WorldSettings::parse(settings);
        let history_seed = settings.history.filter(|&h| h != seed);
        let Built {
            world,
            namer,
            name,
            retries,
        } = build(seed, &settings);
        let mut history = History::with_tuning(
            history_seed.unwrap_or(seed),
            seed,
            world,
            namer,
            history::Tuning::from_settings(&settings),
        );
        history.write_prologue(&name);
        Sim {
            seed,
            history_seed,
            name,
            history,
            retries,
        }
    }

    pub fn contract_version() -> u32 {
        CONTRACT_VERSION
    }

    pub fn year(&self) -> i32 {
        self.history.year
    }

    /// How long the next tick is, in twelfths of a year (0007). Always 12 today: see scheduler.rs.
    pub fn tick_twelfths(&self) -> u32 {
        scheduler::tick_twelfths(self.history.year + 1)
    }

    /// Advances exactly one year.
    pub fn tick(&mut self) {
        self.history.tick();
    }

    /// 16 hex digits covering the full simulation state.
    pub fn state_hash(&self) -> String {
        let mut hasher = StateHasher::new();
        hasher.u32(self.seed);
        if let Some(history) = self.history_seed {
            hasher.u32(history);
        }
        hasher.str(&self.name);
        self.history.hash(&mut hasher);
        hasher.finish_hex()
    }

    /// The discoveries as a Markdown page for the docs (0409).
    pub fn tech_tree_markdown() -> String {
        learning::tech_tree_markdown()
    }

    /// A one-line score of the map: land share, rivers and biome spread (0061).
    pub fn map_quality(&self) -> String {
        self.history.world.quality_line()
    }

    pub fn world_json(&self) -> String {
        let world = &self.history.world;
        to_json(&WorldInfo {
            seed: self.seed,
            name: self.name.clone(),
            width: WIDTH,
            height: HEIGHT,
            start_year: START_YEAR,
            region_count: (world.regions.len() - 1) as u16,
            regions: world
                .regions
                .iter()
                .enumerate()
                .skip(1)
                .map(|(id, region)| RegionInfo {
                    id: id as u16,
                    name: region.name.clone(),
                    x: region.x,
                    y: region.y,
                    // Rounded so the number on the page stays short; the core keeps the exact one.
                    fertility: libm::round(region.fertility * 1000.0) / 1000.0,
                })
                .collect(),
            labels: world.labels.clone(),
            plates: world.plates.clone(),
            settings: world.settings.clone(),
            retries: self.retries,
        })
    }

    /// A read-only score of the generated map, as its own JSON object and not part of the
    /// contract: land share, rivers, biome spread, livable land, landmasses and regions.
    pub fn quality_report(&self) -> String {
        to_json(&self.history.world.quality())
    }

    /// Everything that changed since the last call. Clears the list.
    pub fn take_changes_json(&mut self) -> String {
        to_json(&self.history.take_changes())
    }

    /// Details for one civ, or "null" if the id was never used.
    pub fn civ_detail_json(&self, id: u16) -> String {
        to_json(&self.history.detail(id))
    }

    /// 0160: what a region yields, best first, as a JSON list of names such as `["Iron","Salt"]`.
    /// Goods nobody knows of yet, such as coal before its age, are left out.
    pub fn region_goods_json(&self, region: u16) -> String {
        to_json(&self.history.goods_of(region))
    }

    /// Family, allies and rivals of one person (`PersonTies`), or "null".
    pub fn person_ties_json(&self, id: u32) -> String {
        to_json(&self.history.person_ties(id))
    }

    /// Details for one settlement, or "null" if the id was never used.
    pub fn city_detail_json(&self, id: u16) -> String {
        to_json(&self.history.city_detail(id))
    }

    /// A realm's rulers as plain text, oldest first. Empty when it never had one.
    pub fn genealogy_text(&self, civ: u16) -> String {
        self.history.genealogy_text(civ)
    }

    // ---- The god game. Nothing here changes a world that nobody plays god in. ----

    /// Domains, gifts and flaws to choose from before the game starts.
    pub fn god_setup_json() -> String {
        gods::view::setup().to_string()
    }

    /// One act, between two years. See `gods/acts.rs` for the numbers. Returns the outcome.
    pub fn act_json(&mut self, kind: u8, target: u32, choice: u32) -> String {
        to_json(&self.history.divine(kind, target, choice))
    }

    /// Price, odds and what stands in the way of an act. Changes nothing.
    pub fn quote_json(&self, kind: u8, target: u32, choice: u32) -> String {
        to_json(&self.history.quote(kind, target, choice))
    }

    /// Everything the player's god knows, or "null" when nobody plays.
    pub fn god_json(&self) -> String {
        to_json(&self.history.god_view())
    }

    /// Remembers the present, for the next report.
    pub fn begin_round(&mut self) {
        self.history.begin_round();
    }

    /// What changed since `begin_round`, or "null".
    pub fn report_json(&self) -> String {
        to_json(&self.history.god_report())
    }

    /// A few numbers about the player's people, to compare two histories.
    pub fn summary_json(&self) -> String {
        to_json(&self.history.summary())
    }

    /// Per region: the god most people believe in, 1 being the player, or 0. Null while nobody plays.
    pub fn region_god_ptr(&self) -> *const u8 {
        let gods = self.history.gods.as_ref();
        gods.map_or(std::ptr::null(), |gods| gods.leading.as_ptr())
    }

    /// Per region: how strongly they believe in it, 0 to 255. Null while nobody plays.
    pub fn region_belief_ptr(&self) -> *const u8 {
        let gods = self.history.gods.as_ref();
        gods.map_or(std::ptr::null(), |gods| gods.strength.as_ptr())
    }

    pub fn region_faith_ptr(&self) -> *const u16 {
        self.history.faith_of.as_ptr()
    }

    pub fn region_folk_ptr(&self) -> *const u16 {
        self.history.folk_of.as_ptr()
    }

    pub fn region_state_ptr(&self) -> *const u8 {
        self.history.state.as_ptr()
    }

    pub fn region_development_ptr(&self) -> *const u8 {
        self.history.development.as_ptr()
    }

    pub fn biome_ptr(&self) -> *const u8 {
        self.history.world.biome.as_ptr()
    }

    pub fn elevation_ptr(&self) -> *const u8 {
        self.history.world.elevation.as_ptr()
    }

    pub fn flags_ptr(&self) -> *const u8 {
        self.history.world.flags.as_ptr()
    }

    pub fn cell_plate_ptr(&self) -> *const u8 {
        self.history.world.cell_plate.as_ptr()
    }

    pub fn cell_region_ptr(&self) -> *const u16 {
        self.history.world.cell_region.as_ptr()
    }

    pub fn region_owner_ptr(&self) -> *const u16 {
        self.history.owner.as_ptr()
    }

    pub fn region_population_ptr(&self) -> *const u32 {
        self.history.people_rounded.as_ptr()
    }
}

/// For native tools and tests. The page uses the array views instead.
impl Sim {
    pub fn owners(&self) -> &[u16] {
        &self.history.owner
    }

    pub fn populations(&self) -> &[u32] {
        &self.history.people_rounded
    }

    /// For the batch tool and tests that look inside: faith, people, state bits, development.
    pub fn land(&self, region: usize) -> (u16, u16, u8, u8) {
        let history = &self.history;
        (
            history.faith_of[region],
            history.folk_of[region],
            history.state[region],
            history.development[region],
        )
    }

    pub fn fertility(&self, region: usize) -> f64 {
        self.history.world.regions[region].fertility
    }

    pub fn area(&self, region: usize) -> u32 {
        self.history.world.regions[region].area
    }

    /// Land neighbors of a region, in id order.
    pub fn neighbors(&self, region: usize) -> &[u16] {
        &self.history.world.regions[region].neighbors
    }

    /// The main biome of a region, as in worldgen's `biome` codes.
    pub fn region_biome(&self, region: usize) -> u8 {
        self.history.world.regions[region].biome
    }
}

fn to_json<T: serde::Serialize>(value: &T) -> String {
    serde_json::to_string(value).expect("contract records always convert to JSON")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_tick_is_one_year() {
        let mut sim = Sim::new(42);
        assert_eq!(sim.year(), -2999);
        for _ in 0..500 {
            sim.tick();
        }
        assert_eq!(sim.year(), -2499);
    }

    #[test]
    fn same_seed_same_history() {
        let (mut a, mut b) = (Sim::new(42), Sim::new(42));
        for _ in 0..100 {
            a.tick();
            b.tick();
            assert_eq!(a.state_hash(), b.state_hash());
        }
    }

    #[test]
    fn hash_depends_on_seed_and_year() {
        let mut sim = Sim::new(42);
        let start = sim.state_hash();
        assert_ne!(start, Sim::new(43).state_hash());
        sim.tick();
        assert_ne!(start, sim.state_hash());
    }

    #[test]
    fn reading_changes_does_not_affect_history() {
        let (mut read_often, mut never_read) = (Sim::new(42), Sim::new(42));
        for _ in 0..100 {
            read_often.tick();
            read_often.take_changes_json();
            never_read.tick();
        }
        assert_eq!(read_often.state_hash(), never_read.state_hash());
    }

    #[test]
    fn json_uses_the_contract_field_names() {
        let mut sim = Sim::new(42);
        let world: serde_json::Value = serde_json::from_str(&sim.world_json()).unwrap();
        assert_eq!(world["startYear"], -2999);
        let count = world["regionCount"].as_u64().unwrap();
        assert_eq!(world["regions"].as_array().unwrap().len() as u64, count);
        assert_eq!(world["regions"][0]["id"], 1);
        let changes: serde_json::Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        assert_eq!(changes["year"], -2999);
        assert!(changes["civs"][0]["endedYear"].is_null());
        assert!(changes["settlements"][0]["foundedYear"].is_i64());
        assert!(changes["events"].is_array());
    }
}
