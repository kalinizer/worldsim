//! The eight ages: they step one at a time, all get reached, and civs develop unevenly.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

/// Runs a world to 2,500 CE. Returns the highest age reached, the most ages alive at once
/// after 1800 CE, and how many civs ended on each path (index 0 is none).
fn run(seed: u32) -> (u64, usize, [usize; 6]) {
    let mut sim = Sim::new(seed);
    let mut ages: BTreeMap<u64, u64> = BTreeMap::new();
    let (mut highest, mut mixed) = (0, 0);
    let mut paths: BTreeMap<u64, u64> = BTreeMap::new();
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            assert!(text.chars().count() <= 120, "seed {seed}: {text}");
        }
        for civ in changes["civs"].as_array().unwrap() {
            let (id, age) = (civ["id"].as_u64().unwrap(), civ["age"].as_u64().unwrap());
            if let Some(&old) = ages.get(&id) {
                assert!(
                    old.abs_diff(age) <= 1,
                    "seed {seed}: civ {id} jumped {old} to {age}"
                );
            }
            ages.insert(id, age);
            paths.insert(id, civ["path"].as_u64().unwrap());
            highest = highest.max(age);
        }
        if sim.year() >= 1_800 {
            let alive: Vec<u64> = changes["civs"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|c| c["endedYear"].is_null() && c["stage"] != 0)
                .map(|c| c["id"].as_u64().unwrap())
                .collect();
            let mut seen: Vec<u64> = alive.iter().map(|id| ages[id]).collect();
            seen.sort_unstable();
            seen.dedup();
            mixed = mixed.max(seen.len());
        }
    }
    let mut counts = [0; 6];
    for path in paths.values() {
        counts[*path as usize] += 1;
    }
    (highest, mixed, counts)
}

#[test]
fn ages_step_by_one_and_all_are_reached() {
    for seed in [2, 3, 5] {
        let (highest, _, _) = run(seed);
        assert_eq!(highest, 7, "seed {seed} never reached the space age");
    }
}

#[test]
fn several_ages_live_side_by_side() {
    for seed in [2, 3, 5] {
        let (_, mixed, _) = run(seed);
        assert!(
            mixed >= 3,
            "seed {seed}: only {mixed} ages at once after 1800"
        );
    }
}

#[test]
fn realms_pick_varied_paths() {
    let (_, _, counts) = run(3);
    let used = counts[1..].iter().filter(|&&n| n > 0).count();
    assert!(used >= 3, "paths used: {counts:?}");
}
