//! Military eras: what the events say about arms, and how many there are.

use serde_json::Value;
use world_sim_core::Sim;

const KINDS: [&str; 13] = [
    "bronze spears",
    "chariots",
    "iron weapons",
    "horse archers",
    "heavy knights",
    "pikes and crossbows",
    "cannon",
    "muskets",
    "rifles and railways",
    "machine guns and trenches",
    "tanks and planes",
    "missiles",
    "drones",
];

type Seen = (Vec<(i32, u64, String, bool)>, Vec<(i32, u64)>);

/// Every event as (year, type, text, epoch), and the highest age seen by each year.
fn events(seed: u32) -> Seen {
    let mut sim = Sim::new(seed);
    let (mut all, mut ages, mut top) = (Vec::new(), Vec::new(), 0);
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            top = top.max(civ["age"].as_u64().unwrap());
        }
        ages.push((sim.year(), top));
        for e in changes["events"].as_array().unwrap() {
            all.push((
                sim.year(),
                e["type"].as_u64().unwrap(),
                e["text"].as_str().unwrap().to_owned(),
                e["epoch"].as_bool().unwrap_or(false),
            ));
        }
    }
    (all, ages)
}

#[test]
fn every_kind_is_reached_and_announced_a_few_times() {
    for seed in [5, 6, 7] {
        let (all, _) = events(seed);
        let mut total = 0;
        for kind in KINDS {
            let mine: Vec<_> = all
                .iter()
                .filter(|e| e.1 == 3 && e.2.contains(kind))
                .collect();
            assert!(!mine.is_empty(), "seed {seed}: nobody fielded {kind}");
            assert!(mine[0].0 <= 2_400, "seed {seed}: {kind} came after 2400");
            total += mine.len();
        }
        assert!(
            (25..=60).contains(&total),
            "seed {seed}: {total} arms events"
        );
        let epochs = all.iter().filter(|e| e.3 && e.2.contains("cannon")).count();
        assert!(epochs >= 1, "seed {seed}: the first cannon is no epoch");
    }
}

#[test]
fn texts_fit_the_age_of_war() {
    for seed in [5, 8] {
        let (all, ages) = events(seed);
        for (year, _, text, _) in all.iter().filter(|e| e.1 == 0) {
            let top = ages.iter().find(|a| a.0 == *year).unwrap().1;
            if text.contains("cannon") {
                assert!(top >= 2, "seed {seed}, {year}: {text}");
            }
            // Whole lower-case words only, so a place such as Antanka is no tank.
            let words: Vec<&str> = text.split(|c: char| !c.is_ascii_alphabetic()).collect();
            for word in ["tank", "bombed", "bombers", "plane", "drone", "cyber"] {
                if words.iter().any(|w| w.starts_with(word)) {
                    assert!(top >= 4, "seed {seed}, {year}: {text}");
                }
            }
        }
    }
}
