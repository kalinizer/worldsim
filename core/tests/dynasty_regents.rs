//! Child rulers get a regent until they come of age, told through the public interface.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [1, 7, 42];
const REGENT_WHY: &str = "a regent governed for a child ruler";
const POLITICS: u64 = 9;

fn collect(seed: u32, years: u32) -> (Vec<String>, String) {
    let mut sim = Sim::new(seed);
    let mut told = Vec::new();
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["why"].as_str() == Some(REGENT_WHY) {
                told.push(event.to_string());
            }
        }
    }
    (told, sim.state_hash())
}

#[test]
fn child_rulers_get_regents_and_events_follow_the_rules() {
    let mut total = 0;
    for seed in SEEDS {
        let (told, _) = collect(seed, YEARS);
        println!("seed {seed}: {} regency events", told.len());
        for raw in &told {
            let event: Value = serde_json::from_str(raw).unwrap();
            let text = event["text"].as_str().unwrap();
            assert!(
                text.chars().count() <= 120,
                "text too long ({} chars): {text}",
                text.chars().count()
            );
            assert!(text.ends_with('.'), "no full stop: {text}");
            assert!(!text.contains("**"), "double asterisk: {text}");
            assert!(!text.contains("  "), "double space: {text}");
            assert!(!text.contains('\u{2014}'), "em dash: {text}");
            let stars = text.matches('*').count();
            assert!(
                stars >= 2 && stars.is_multiple_of(2),
                "names not in asterisks: {text}"
            );
            assert_eq!(event["type"], POLITICS);
            assert_eq!(event["major"].as_bool(), Some(false));
            assert!(!event["civs"].as_array().unwrap().is_empty());
            assert!(event["region"].as_u64().unwrap() >= 1);
        }
        total += told.len();
    }
    assert!(total >= 1, "no child ruler had a regent in {YEARS} years");
}

#[test]
fn the_same_seed_gives_the_same_regents() {
    let first = collect(42, YEARS);
    let second = collect(42, YEARS);
    assert!(!first.0.is_empty(), "no regency events in seed 42");
    assert_eq!(first, second);
}
