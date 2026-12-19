//! Border friction: long borders between different cultures produce sober quarrels.

use serde_json::Value;
use world_sim_core::{Sim, contract::event::DIPLOMACY};

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [42, 7, 2024];

fn is_friction_event(text: &str) -> bool {
    text.contains("traded insults along their border.")
        || text.contains("argued over the border near ")
        || text.contains("grazing cattle across the border.")
        || text.contains("worsened the mood between ")
}

#[test]
fn border_friction_is_told_and_reads_well() {
    let mut total = 0;
    let mut kinds = [0usize; 4];
    for seed in SEEDS {
        let mut sim = Sim::new(seed);
        let mut seen = 0;
        for _ in 0..YEARS {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                if event["type"] != DIPLOMACY {
                    continue;
                }
                let text = event["text"].as_str().unwrap();
                if !is_friction_event(text) {
                    continue;
                }
                assert!(text.chars().count() <= 120, "{text}");
                assert!(text.ends_with('.'), "{text}");
                assert!(!text.contains("**"), "{text}");
                assert!(!text.contains("  "), "{text}");
                assert!(!text.contains('\u{2014}'), "{text}");
                assert_eq!(text.matches('*').count() % 2, 0, "{text}");
                let civs = event["civs"].as_array().unwrap();
                assert_eq!(civs.len(), 2, "{text}");
                assert_ne!(civs[0], civs[1], "{text}");
                assert!(event["region"].as_u64().unwrap() >= 1, "{text}");
                assert!(!event["major"].as_bool().unwrap(), "{text}");
                assert_eq!(event["year"].as_i64().unwrap().rem_euclid(5), 0, "{text}");
                let kind = if text.contains("traded insults") {
                    0
                } else if text.contains("argued over") {
                    1
                } else if text.contains("grazing cattle") {
                    2
                } else {
                    3
                };
                kinds[kind] += 1;
                seen += 1;
            }
        }
        eprintln!("seed {seed}: {seen} border friction events");
        total += seen;
    }
    eprintln!("border friction events by kind: {kinds:?}");
    assert!(total >= 1, "no border friction was ever told");
}

#[test]
fn border_friction_history_is_deterministic() {
    let mut a = Sim::new(42);
    let mut b = Sim::new(42);
    for year in 1..=2_000 {
        a.tick();
        b.tick();
        assert_eq!(
            a.state_hash(),
            b.state_hash(),
            "hash differs in year {year}"
        );
        assert_eq!(
            a.take_changes_json(),
            b.take_changes_json(),
            "changes differ in year {year}"
        );
    }
}
