//! Late authoritarian realms may keep a secret police, and its events are sober and deterministic.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [7, 11, 42];
const POLITICS: u64 = 9;
const INDUSTRIAL: u64 = 4;

struct Run {
    events: Vec<(i32, String, u64)>,
    hash: String,
}

fn run_seed(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let initial: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    for civ in initial["civs"].as_array().unwrap() {
        civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
    }
    let mut found = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if event["type"] != POLITICS || !text.to_ascii_lowercase().contains("secret police") {
                continue;
            }
            let at = format!("seed {seed}, year {year}: {text}");
            assert_eq!(event["major"], false, "{at}");
            let named: Vec<u64> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|civ| civ.as_u64().unwrap())
                .collect();
            assert_eq!(named.len(), 1, "{at}");
            let civ = civs.get(&named[0]).unwrap_or_else(|| panic!("{at}"));
            let name = civ["name"].as_str().unwrap();
            assert!(text.contains(&format!("*{name}*")), "{at}");
            // A realm that falls behind the industrial age may dissolve an existing force.
            if !text.contains("dissolved its secret police") {
                assert!(
                    civ["age"].as_u64().unwrap() >= INDUSTRIAL,
                    "{at}: secret police before the industrial age"
                );
            }
            assert!(text.chars().count() <= 120, "{at}");
            assert!(text.ends_with('.'), "{at}");
            assert_eq!(text.matches('*').count() % 2, 0, "{at}");
            assert!(!text.contains("**") && !text.contains("  "), "{at}");
            assert!(!text.contains('\u{2014}'), "{at}");
            found.push((year, text.to_owned(), named[0]));
        }
    }
    Run {
        events: found,
        hash: sim.state_hash(),
    }
}

#[test]
fn secret_police_events_appear_late_and_are_sober() {
    let mut total = 0;
    let mut founded = 0;
    for seed in SEEDS {
        let run = run_seed(seed);
        total += run.events.len();
        founded += run
            .events
            .iter()
            .filter(|(_, text, _)| text.contains("founded a secret police"))
            .count();
    }
    assert!(total > 0, "no secret police events in any world");
    assert!(founded > 0, "secret police never founded");
}

#[test]
fn secret_police_history_is_deterministic() {
    let a = run_seed(42);
    let b = run_seed(42);
    assert_eq!(a.hash, b.hash);
    assert_eq!(a.events, b.events);
}
