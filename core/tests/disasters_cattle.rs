//! Cattle plagues, seen only through the public interface.

use serde_json::Value;
use world_sim_core::Sim;

const DISASTER: u64 = 6;

fn is_cattle_plague(text: &str) -> bool {
    text.to_ascii_lowercase().contains("cattle plague")
}

/// Every cattle plague event in a run, and the final state hash.
fn collect(seed: u32, years: u32) -> (Vec<String>, String) {
    let mut sim = Sim::new(seed);
    let mut told = Vec::new();
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["type"] == DISASTER {
                let text = event["text"].as_str().unwrap();
                if is_cattle_plague(text) {
                    told.push(event.to_string());
                }
            }
        }
    }
    (told, sim.state_hash())
}

#[test]
fn cattle_plagues_are_told_soberly() {
    let (told, _) = collect(1, 5_500);
    assert!(!told.is_empty(), "no cattle plague in 5,500 years");
    for raw in &told {
        let event: Value = serde_json::from_str(raw).unwrap();
        let text = event["text"].as_str().unwrap();
        assert!(
            text.chars().count() <= 120,
            "text too long ({} chars): {text}",
            text.chars().count()
        );
        assert!(!text.contains("**"), "double asterisk: {text}");
        assert!(!text.contains("  "), "double space: {text}");
        assert!(!text.contains('\u{2014}'), "em dash: {text}");
        let stars = text.matches('*').count();
        assert!(
            stars >= 2 && stars.is_multiple_of(2),
            "names not in asterisks: {text}"
        );
        assert_eq!(event["type"], DISASTER);
        assert_eq!(event["major"].as_bool(), Some(false));
        assert!(event["region"].as_u64().unwrap() >= 1);
        assert!(!event["civs"].as_array().unwrap().is_empty());
    }
}

#[test]
fn the_same_seed_gives_the_same_cattle_plagues() {
    let first = collect(2, 4_000);
    let second = collect(2, 4_000);
    assert!(!first.0.is_empty(), "no cattle plague in 4,000 years");
    assert_eq!(first, second);
}
