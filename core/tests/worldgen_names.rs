//! Narrow straits and isthmuses are found on the finished map and named for their land.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

fn world(seed: u32) -> Value {
    serde_json::from_str(&Sim::new(seed).world_json()).unwrap()
}

fn labels(world: &Value) -> &[Value] {
    world["labels"].as_array().unwrap()
}

#[test]
fn straits_and_isthmuses_are_named() {
    let (first, again) = (world(42), world(42));
    assert_eq!(first["labels"], again["labels"]);

    let mut straits = 0;
    let mut isthmuses = 0;
    for seed in 1..=48 {
        let data = world(seed);
        let width = data["width"].as_u64().unwrap();
        let height = data["height"].as_u64().unwrap();
        let names: BTreeSet<String> = data["regions"]
            .as_array()
            .unwrap()
            .iter()
            .map(|region| region["name"].as_str().unwrap().to_owned())
            .collect();
        let mut seen = BTreeSet::new();
        for label in labels(&data) {
            let text = label["text"].as_str().unwrap();
            assert!(!text.is_empty(), "seed {seed}: empty label");
            assert!(text.chars().count() <= 120, "seed {seed}: {text}");
            assert!(
                !text.contains("**") && !text.contains("  ") && !text.contains('*'),
                "seed {seed}: bad spacing or marks in {text:?}"
            );
            assert!(!text.contains('\u{2014}'), "seed {seed}: em dash in {text}");
            assert_eq!(text, text.trim(), "seed {seed}: padded label {text:?}");
            assert!(
                seen.insert(text.to_owned()),
                "seed {seed}: repeated label {text}"
            );
            let x = label["x"].as_u64().unwrap();
            let y = label["y"].as_u64().unwrap();
            assert!(x < width && y < height, "seed {seed}: {text} off the map");
            let kind = label["kind"].as_str().unwrap();
            assert!(
                matches!(kind, "sea" | "mountains" | "desert"),
                "seed {seed}: unknown label kind {kind}"
            );
            if let Some(name) = text.strip_prefix("Strait of ") {
                straits += 1;
                assert_eq!(kind, "sea", "seed {seed}: {text}");
                assert!(names.contains(name), "seed {seed}: {text} names no region");
            } else if let Some(name) = text.strip_prefix("Isthmus of ") {
                isthmuses += 1;
                assert_eq!(kind, "mountains", "seed {seed}: {text}");
                assert!(names.contains(name), "seed {seed}: {text} names no region");
            }
        }
        if straits > 0 && isthmuses > 0 {
            break;
        }
    }
    assert!(straits > 0, "no straits were named");
    assert!(isthmuses > 0, "no isthmuses were named");
}

#[test]
fn named_land_stays_put_and_history_stays_the_same() {
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        let start: Value = serde_json::from_str(&sim.world_json()).unwrap();
        let before = labels(&start).to_vec();
        let mut other = Sim::new(seed);
        for _ in 0..50 {
            sim.tick();
            other.tick();
        }
        assert_eq!(sim.state_hash(), other.state_hash(), "seed {seed}");
        let later: Value = serde_json::from_str(&sim.world_json()).unwrap();
        assert_eq!(labels(&later), before.as_slice(), "seed {seed}");
    }
}
