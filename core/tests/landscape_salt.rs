//! Long-irrigated dry fields slowly turn salty, in a small and sober way.

use serde_json::Value;
use world_sim_core::Sim;

const WHY: &str = "irrigation left salt in the soil";
const YEARS: u32 = 5_500;

fn salt_events(seed: u32, years: u32) -> (Vec<(i64, String)>, Vec<String>, String) {
    let mut sim = Sim::new(seed);
    let mut salt = Vec::new();
    let mut all = Vec::new();
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap().to_owned();
            let why = event["why"].as_str().unwrap_or("");
            if why == WHY {
                salt.push((event["year"].as_i64().unwrap(), text.clone()));
            }
            all.push(text);
        }
    }
    (salt, all, sim.state_hash())
}

#[test]
fn salt_gathers_in_long_irrigated_dry_fields() {
    let mut total = 0;
    for seed in [42, 7, 99] {
        let (salt, all, _) = salt_events(seed, YEARS);
        println!("seed {seed}: {} salt events", salt.len());
        total += salt.len();
        for (_, text) in &salt {
            assert!(text.chars().count() <= 120, "{text}");
            assert!(text.ends_with('.'), "{text}");
            assert!(!text.contains("  "), "{text}");
            assert!(!text.contains("**"), "{text}");
            assert!(!text.contains('\u{2014}'), "{text}");
            assert!(text.contains('*'), "no name in: {text}");
        }
        assert!(all.len() > salt.len());
    }
    assert!(total >= 1, "no salted fields in any seed");
}

#[test]
fn salt_takes_centuries_to_gather() {
    for seed in [42, 7] {
        let (salt, _, _) = salt_events(seed, 200);
        assert!(salt.is_empty(), "salt too early in seed {seed}: {salt:?}");
    }
}

#[test]
fn the_same_seed_salts_the_same_fields() {
    let run = |seed| {
        let mut sim = Sim::new(seed);
        let mut events = Vec::new();
        for _ in 0..YEARS {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                if event["why"].as_str() == Some(WHY) {
                    events.push((
                        event["year"].as_i64().unwrap(),
                        event["region"].as_u64().unwrap(),
                        event["text"].as_str().unwrap().to_owned(),
                    ));
                }
            }
        }
        (events, sim.state_hash())
    };
    assert_eq!(run(7), run(7));
}
