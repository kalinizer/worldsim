//! World history simulation. Owns all state and knows nothing about browsers.

pub mod contract;
mod hash;
mod names;
mod noise;
mod rng;
mod worldgen;

use contract::{CONTRACT_VERSION, Changes, HEIGHT, RegionInfo, START_YEAR, WIDTH, WorldInfo};
use hash::StateHasher;
use names::Namer;
use rng::{Rng, Stream};
use wasm_bindgen::prelude::*;
use worldgen::World;

#[wasm_bindgen]
pub struct Sim {
    seed: u32,
    year: i32,
    name: String,
    namer: Namer,
    world: World,

    // Indexed by region id, so slot 0 ("no region") always exists.
    region_owner: Vec<u16>,
    region_population: Vec<u32>,

    /// Not part of `state_hash`: how often the page reads it must not matter.
    pending: Changes,
}

#[wasm_bindgen]
impl Sim {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Sim {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        let name = namer.world();
        let world = World::generate(&mut Rng::new(seed, Stream::Terrain), &mut namer);
        let slots = world.regions.len();
        Sim {
            seed,
            year: START_YEAR,
            name,
            namer,
            world,
            region_owner: vec![0; slots],
            region_population: vec![0; slots],
            pending: Changes::default(),
        }
    }

    pub fn contract_version() -> u32 {
        CONTRACT_VERSION
    }

    pub fn year(&self) -> i32 {
        self.year
    }

    /// Advances exactly one year.
    pub fn tick(&mut self) {
        self.year += 1;
    }

    /// 16 hex digits covering the full simulation state.
    pub fn state_hash(&self) -> String {
        let mut hasher = StateHasher::new();
        hasher.u32(self.seed);
        hasher.i32(self.year);
        hasher.str(&self.name);
        hasher.u128(self.namer.position());
        hasher.bytes(&self.world.biome);
        hasher.bytes(&self.world.elevation);
        hasher.bytes(&self.world.flags);
        for &region in &self.world.cell_region {
            hasher.bytes(&region.to_le_bytes());
        }
        for &owner in &self.region_owner {
            hasher.bytes(&owner.to_le_bytes());
        }
        for &population in &self.region_population {
            hasher.u32(population);
        }
        hasher.finish_hex()
    }

    pub fn world_json(&self) -> String {
        to_json(&WorldInfo {
            seed: self.seed,
            name: self.name.clone(),
            width: WIDTH,
            height: HEIGHT,
            start_year: START_YEAR,
            region_count: (self.region_owner.len() - 1) as u16,
            regions: self
                .world
                .regions
                .iter()
                .enumerate()
                .skip(1)
                .map(|(id, region)| RegionInfo {
                    id: id as u16,
                    name: region.name.clone(),
                    x: region.x,
                    y: region.y,
                })
                .collect(),
            labels: self.world.labels.clone(),
        })
    }

    /// Everything that changed since the last call. Clears the list.
    pub fn take_changes_json(&mut self) -> String {
        let mut changes = std::mem::take(&mut self.pending);
        changes.year = self.year;
        to_json(&changes)
    }

    /// Details for one civ, or "null". There are no civs before M3.
    pub fn civ_detail_json(&self, _id: u16) -> String {
        "null".to_owned()
    }

    pub fn biome_ptr(&self) -> *const u8 {
        self.world.biome.as_ptr()
    }

    pub fn elevation_ptr(&self) -> *const u8 {
        self.world.elevation.as_ptr()
    }

    pub fn flags_ptr(&self) -> *const u8 {
        self.world.flags.as_ptr()
    }

    pub fn cell_region_ptr(&self) -> *const u16 {
        self.world.cell_region.as_ptr()
    }

    pub fn region_owner_ptr(&self) -> *const u16 {
        self.region_owner.as_ptr()
    }

    pub fn region_population_ptr(&self) -> *const u32 {
        self.region_population.as_ptr()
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
        assert_eq!(
            sim.take_changes_json(),
            r#"{"year":-2999,"civs":[],"settlements":[],"events":[]}"#
        );
    }
}
