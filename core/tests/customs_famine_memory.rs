//! Famine memory: lean years leave a custom or proverb in a realm.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const FAMINE_MEMORY_GAP: i64 = 120;
const FAMINE_PHRASES: [&str; 5] = [
    "sharing the last loaf.",
    "count the grain twice before winter.",
    "saving bread for guests.",
    "a full granary is a wall against hunger.",
    "whenever bread is shared.",
];

fn is_famine_memory(text: &str) -> bool {
    FAMINE_PHRASES.iter().any(|phrase| text.ends_with(phrase))
}

fn check_text(seed: u32, text: &str) {
    assert!(text.chars().count() <= 120, "seed {seed}: {text}");
    assert!(text.ends_with('.'), "seed {seed}: {text}");
    assert!(
        !text.contains("**")
            && !text.contains("  ")
            && !text.contains('\u{2014}')
            && text.contains('*'),
        "seed {seed}: {text}"
    );
    assert_eq!(text.matches('*').count(), 2, "seed {seed}: {text}");
    let start = text.find('*').unwrap() + 1;
    let end = text.rfind('*').unwrap();
    assert!(!text[start..end].is_empty(), "seed {seed}: {text}");
}

/// Every famine memory event in a run, as year, civ id and text, plus the final state hash.
fn collect(seed: u32, years: u32) -> (Vec<(i64, u64, String)>, String) {
    let mut sim = Sim::new(seed);
    let mut told = Vec::new();
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if event["type"] != 9 || !is_famine_memory(text) {
                continue;
            }
            check_text(seed, text);
            assert_eq!(event["major"].as_bool(), Some(false), "seed {seed}: {text}");
            let civs = event["civs"].as_array().unwrap();
            assert_eq!(civs.len(), 1, "seed {seed}: {text}");
            let year = event["year"].as_i64().unwrap();
            let civ = civs[0].as_u64().unwrap();
            told.push((year, civ, text.to_owned()));
        }
    }
    (told, sim.state_hash())
}

#[test]
fn famine_years_leave_proverbs_and_customs() {
    for seed in [42, 7, 99] {
        let (told, _) = collect(seed, YEARS);
        println!("seed {seed}: {} famine memory events", told.len());
        assert!(
            !told.is_empty(),
            "seed {seed}: no famine memory in {YEARS} years"
        );
        assert!(told.len() <= 200, "seed {seed}: {} events", told.len());
        let mut last: BTreeMap<u64, i64> = BTreeMap::new();
        for (year, civ, text) in &told {
            if let Some(previous) = last.insert(*civ, *year) {
                assert!(
                    year - previous >= FAMINE_MEMORY_GAP,
                    "seed {seed}: {text} came {} years after the last",
                    year - previous
                );
            }
        }
    }
}

#[test]
fn famine_memory_is_deterministic_and_hashed() {
    let first = collect(42, YEARS);
    let second = collect(42, YEARS);
    assert!(!first.0.is_empty(), "no famine memory in {YEARS} years");
    assert_eq!(first, second);
    assert_eq!(first.1.len(), 16);
}
