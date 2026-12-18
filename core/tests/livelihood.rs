//! Mines, crops and health, seen only through the public interface.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;

/// Words that only the livelihood system uses in its events.
const MARKERS: [&str; 12] = [
    "granar",
    "terrace",
    "paddies",
    "canals",
    "ghost town",
    "ran out",
    "Cholera",
    "scurvy",
    "murrain",
    "dam",
    "hospital",
    "potatoes",
];

fn run(seed: u32) -> (usize, usize, f64) {
    let mut sim = Sim::new(seed);
    let (mut told, mut longest, mut people) = (0, 0, 0.0);
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            longest = longest.max(text.chars().count());
            assert!(!text.contains("  ") && !text.contains('\u{2014}'), "{text}");
            told += usize::from(MARKERS.iter().any(|m| text.contains(m)));
        }
        for stat in changes["stats"].as_array().unwrap() {
            people = stat["population"].as_f64().unwrap();
        }
    }
    (told, longest, people)
}

#[test]
fn livelihood_tells_a_modest_story_and_worlds_stay_alive() {
    for seed in [42, 7, 99] {
        let (told, longest, people) = run(seed);
        assert!(told > 20, "seed {seed}: only {told} events");
        assert!(told < 600, "seed {seed}: {told} events is too many");
        assert!(longest <= 120);
        assert!(people > 1.0e7, "seed {seed}: population {people}");
    }
}

#[test]
fn same_seed_gives_same_hash() {
    let hash = |seed| {
        let mut sim = Sim::new(seed);
        for _ in 0..1_500 {
            sim.tick();
        }
        sim.state_hash()
    };
    assert_eq!(hash(5), hash(5));
}
