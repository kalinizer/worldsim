//! How many settlements of each size stand at a few years.
//!
//! cargo run --release --manifest-path core/Cargo.toml --example cities -- [seed ...]

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

fn main() {
    let seeds: Vec<u32> = std::env::args()
        .skip(1)
        .filter_map(|arg| arg.parse().ok())
        .collect();
    for seed in seeds {
        let mut sim = Sim::new(seed);
        let mut towns: BTreeMap<u64, (u64, f64)> = BTreeMap::new();
        for year in -2_998..=2_400 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for town in changes["settlements"].as_array().into_iter().flatten() {
                let id = town["id"].as_u64().unwrap();
                if town["endedYear"].is_null() {
                    let people = town["population"].as_f64().unwrap_or(0.0);
                    towns.insert(id, (town["size"].as_u64().unwrap(), people));
                } else {
                    towns.remove(&id);
                }
            }
            if [1_400, 1_850, 1_960, 2_050, 2_200, 2_400].contains(&year) {
                let mut count = [0; 8];
                for &(size, _) in towns.values() {
                    count[size as usize] += 1;
                }
                let mut people: Vec<f64> = towns.values().map(|town| town.1 / 1_000.0).collect();
                people.sort_by(f64::total_cmp);
                let at = |part: usize| people[(people.len() - 1) * part / 10].round();
                println!(
                    "seed {seed} year {year}: {count:?}, thousands of people at 30, 50, 70, 90%: {} {} {} {}",
                    at(3),
                    at(5),
                    at(7),
                    at(9)
                );
            }
        }
    }
}
