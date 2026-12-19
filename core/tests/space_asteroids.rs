//! Asteroid mining in the late space age.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 4] = [42, 7, 11, 100];
const EXPLORATION: u64 = 10;
const STATION: u64 = 12;

struct World {
    first_station: Option<i64>,
    events: Vec<Value>,
}

fn run(seed: u32) -> World {
    let mut sim = Sim::new(seed);
    let mut world = World {
        first_station: None,
        events: Vec::new(),
    };
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for site in changes["sites"].as_array().unwrap() {
            if site["kind"].as_u64() == Some(STATION) && world.first_station.is_none() {
                world.first_station = Some(i64::from(sim.year()));
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap().to_ascii_lowercase();
            if text.contains("asteroid") {
                world.events.push(event.clone());
            }
        }
    }
    world
}

#[test]
fn asteroid_mining_starts_late_and_reads_well() {
    let mut mining_worlds = 0;
    for seed in SEEDS {
        let world = run(seed);
        if !world.events.is_empty() {
            mining_worlds += 1;
        }
        let mut seen_civs = BTreeSet::new();
        for (index, event) in world.events.iter().enumerate() {
            let year = event["year"].as_i64().unwrap();
            let text = event["text"].as_str().unwrap();
            let station = world
                .first_station
                .unwrap_or_else(|| panic!("seed {seed}: asteroid mining before any station"));
            assert!(
                year >= station,
                "seed {seed}: asteroid mining in {year}, before the station in {station}: {text}"
            );
            assert_eq!(
                event["type"].as_u64(),
                Some(EXPLORATION),
                "seed {seed}: {text}"
            );
            assert!(text.chars().count() <= 120, "seed {seed}: {text}");
            assert!(text.ends_with('.'), "seed {seed}: {text}");
            assert_eq!(text.matches('*').count() % 2, 0, "seed {seed}: {text}");
            assert!(
                !text.contains("**") && !text.contains("  ") && !text.contains('\u{2014}'),
                "seed {seed}: {text}"
            );
            let civs = event["civs"].as_array().unwrap();
            assert_eq!(civs.len(), 1, "seed {seed}: {text}");
            assert!(
                seen_civs.insert(civs[0].as_u64().unwrap()),
                "seed {seed}: a realm began asteroid mining twice: {text}"
            );
            assert_eq!(
                event["epoch"].as_bool().unwrap(),
                index == 0,
                "seed {seed}: {text}"
            );
            assert_eq!(
                event["major"].as_bool().unwrap(),
                index == 0,
                "seed {seed}: {text}"
            );
        }
        assert!(
            world.events.len() <= 8,
            "seed {seed}: {} asteroid mining events",
            world.events.len()
        );
    }
    assert!(
        mining_worlds >= 2,
        "asteroid mining began in only {mining_worlds} of 4 worlds"
    );
}

#[test]
fn asteroid_mining_is_repeatable() {
    let run = |seed| {
        let mut sim = Sim::new(seed);
        let mut texts = Vec::new();
        for _ in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if text.to_ascii_lowercase().contains("asteroid") {
                    texts.push(text.to_owned());
                }
            }
        }
        (sim.state_hash(), texts)
    };
    let first = run(42);
    let second = run(42);
    assert_eq!(first.0, second.0, "asteroid mining changed the state hash");
    assert_eq!(first.1, second.1, "asteroid mining events differed");
}
