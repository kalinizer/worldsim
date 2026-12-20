//! Every event says why it happened: causes point back to earlier events, and whys are short.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

fn check_seed(seed: u32) -> (u32, u32, u32, u32) {
    let mut sim = Sim::new(seed);
    let mut seen = BTreeSet::new();
    let (mut major, mut explained, mut caused) = (0, 0, 0);
    let (mut all, mut all_explained) = (0, 0);
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let id = event["id"].as_u64().unwrap();
            let text = event["text"].as_str().unwrap();
            if let Some(cause) = event.get("cause") {
                let cause = cause.as_u64().unwrap();
                assert!(cause != 0 && cause < id, "bad cause in seed {seed}: {text}");
                assert!(
                    seen.contains(&cause),
                    "unknown cause in seed {seed}: {text}"
                );
                caused += 1;
            }
            let why = event.get("why").map(|why| why.as_str().unwrap());
            if let Some(why) = why {
                assert!(!why.is_empty() && why.chars().count() <= 60, "{why}");
                assert!(!why.ends_with('.') && !why.contains("  "), "{why}");
                assert!(why.chars().next().unwrap().is_lowercase(), "{why}");
            }
            all += 1;
            all_explained += u32::from(why.is_some());
            if event["major"] == true {
                major += 1;
                explained += u32::from(why.is_some());
            }
            seen.insert(id);
        }
    }
    assert!(caused > 20, "seed {seed} has only {caused} caused events");
    (major, explained, all, all_explained)
}

#[test]
fn every_event_says_why() {
    for seed in [42, 7] {
        let (major, explained, all, all_explained) = check_seed(seed);
        assert_eq!(
            explained, major,
            "seed {seed}: only {explained} of {major} major events say why"
        );
        assert_eq!(
            all_explained, all,
            "seed {seed}: only {all_explained} of {all} events say why"
        );
    }
}
