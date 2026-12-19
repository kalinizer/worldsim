//! Cuisine fusing along trade routes: dishes pass between peoples and keep their origin.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [3, 42, 2024];
const YEARS: u32 = 5_500;
const DISHES: [&str; 16] = [
    "flatbread",
    "fish stew",
    "rice cakes",
    "millet porridge",
    "pickled greens",
    "smoked fish",
    "spiced oil",
    "bean paste",
    "honey bread",
    "salt pork",
    "herb tea",
    "fruit wine",
    "cheese curds",
    "root stew",
    "noodle soup",
    "roast fowl",
];

fn is_cuisine(text: &str) -> bool {
    DISHES.iter().any(|dish| text.contains(dish))
}

fn starred_names(text: &str) -> Vec<&str> {
    let mut names = Vec::new();
    let mut rest = text;
    while let Some(start) = rest.find('*') {
        let after = &rest[start + 1..];
        let Some(end) = after.find('*') else { break };
        names.push(&after[..end]);
        rest = &after[end + 1..];
    }
    names
}

#[test]
fn cuisines_fuse_and_remember_their_origin() {
    for seed in SEEDS {
        let mut sim = Sim::new(seed);
        let mut folk_names: BTreeSet<String> = BTreeSet::new();
        let mut cuisine_events = Vec::new();
        for step in 0..=YEARS {
            if step > 0 {
                sim.tick();
            }
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for folk in changes["folks"].as_array().unwrap() {
                folk_names.insert(folk["name"].as_str().unwrap().to_owned());
            }
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if event["type"] != 7 || !is_cuisine(text) {
                    continue;
                }
                assert_eq!(event["major"].as_bool(), Some(false), "seed {seed}: {text}");
                assert!(text.chars().count() <= 120, "seed {seed}: {text}");
                assert!(text.ends_with('.'), "seed {seed}: {text}");
                assert!(
                    !text.contains("**")
                        && !text.contains("  ")
                        && !text.contains('\u{2014}')
                        && text.contains(" from the *"),
                    "seed {seed}: {text}"
                );
                let names = starred_names(text);
                assert_eq!(names.len(), 2, "seed {seed}: {text}");
                assert_ne!(names[0], names[1], "seed {seed}: {text}");
                for name in names {
                    assert!(folk_names.contains(name), "seed {seed}: {text}");
                }
                cuisine_events.push(text.to_owned());
            }
        }
        println!("seed {seed}: {} cuisine events", cuisine_events.len());
        assert!(!cuisine_events.is_empty(), "seed {seed}: no cuisine fusing");
        assert!(
            cuisine_events.len() <= 80,
            "seed {seed}: {} cuisine events",
            cuisine_events.len()
        );
    }
}

#[test]
fn cuisine_history_is_deterministic() {
    let mut seen = Sim::new(42);
    let mut quiet = Sim::new(42);
    for _ in 0..1_500 {
        seen.tick();
        quiet.tick();
        let changes: Value = serde_json::from_str(&seen.take_changes_json()).unwrap();
        assert!(changes["events"].is_array());
    }
    assert_eq!(seen.state_hash(), quiet.state_hash());
    assert_eq!(seen.state_hash().len(), 16);
}
