//! 0783: most worlds see a realm fall within 800 years, as the vision's M4 check asks.
//!
//! The check was written when a world started at year 0 with realms already in it. Worlds now
//! start in the tribal age, so the 800 years count from the year the first realm rises.

use serde_json::Value;
use std::collections::BTreeMap;
use world_sim_core::Sim;

const YEARS: u32 = 800;
const SEEDS: [u32; 6] = [1, 2, 3, 7, 42, 99];

/// Realms (not tribes) that fell within `YEARS` years of the first realm rising.
fn collapses(seed: u32) -> usize {
    let mut sim = Sim::new(seed);
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut fallen = std::collections::BTreeSet::new();
    let mut left: Option<u32> = None;
    for _ in 0..6_000 {
        if left == Some(0) {
            break;
        }
        left = left.map(|n| n - 1);
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            let id = civ["id"].as_u64().unwrap();
            // A tribe that never became a realm does not count as a collapse.
            let was_realm = civ["stage"].as_u64().unwrap() > 0
                || civs
                    .get(&id)
                    .is_some_and(|c| c["stage"].as_u64().unwrap() > 0);
            if was_realm && left.is_none() {
                left = Some(YEARS);
            }
            if was_realm && !civ["endedYear"].is_null() {
                fallen.insert(id);
            }
            civs.insert(id, civ.clone());
        }
    }
    fallen.len()
}

#[test]
fn most_worlds_see_a_collapse_within_800_years_of_the_first_realm() {
    let counts: Vec<usize> = SEEDS.iter().map(|&s| collapses(s)).collect();
    let with = counts.iter().filter(|&&n| n > 0).count();
    println!("collapses per seed: {counts:?}");
    assert!(
        with * 2 > SEEDS.len(),
        "only {with} of {} worlds saw a realm fall within {YEARS} years of the first: {counts:?}",
        SEEDS.len()
    );
}
