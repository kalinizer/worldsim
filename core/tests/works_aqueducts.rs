//! Aqueducts: old realms build them in towns, and the log says so.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const MONUMENT: u64 = 9;
const YEARS: u32 = 5_500;

#[derive(Debug, PartialEq)]
struct Seen {
    sites: Vec<Value>,
    events: Vec<String>,
    hash: String,
}

fn run(seed: u32) -> Seen {
    let mut sim = Sim::new(seed);
    let mut sites = BTreeMap::new();
    let mut events = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for site in changes["sites"].as_array().unwrap() {
            if site["kind"].as_u64() == Some(MONUMENT)
                && site["name"]
                    .as_str()
                    .is_some_and(|name| name.contains("Aqueduct"))
            {
                sites.insert(site["id"].as_u64().unwrap(), site.clone());
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if text.contains("Aqueduct") {
                assert!(text.chars().count() <= 120, "too long: {text}");
                assert!(text.ends_with('.'), "no stop: {text}");
                assert_eq!(text.matches('*').count() % 2, 0, "stars: {text}");
                assert!(!text.contains("**") && !text.contains("  "), "{text}");
                assert!(!text.contains('\u{2014}'), "em dash: {text}");
                assert_eq!(event["type"], 8, "{text}");
                assert_eq!(
                    event["why"].as_str().unwrap_or(""),
                    "crowded towns needed clean water",
                    "{text}"
                );
                events.push(text.to_owned());
            }
        }
    }
    Seen {
        sites: sites.into_values().collect(),
        events,
        hash: sim.state_hash(),
    }
}

#[test]
fn aqueducts_are_built_in_old_realms_and_read_well() {
    let mut total = 0;
    for seed in [1, 2, 3] {
        let seen = run(seed);
        assert!(!seen.sites.is_empty(), "seed {seed}: no aqueducts");
        assert!(
            seen.sites.len() <= 6,
            "seed {seed}: {} aqueducts",
            seen.sites.len()
        );
        assert_eq!(seen.events.len(), seen.sites.len(), "seed {seed}");
        for site in &seen.sites {
            let name = site["name"].as_str().unwrap();
            assert!(name.contains("Aqueduct"), "{name}");
            assert!(!name.is_empty() && !name.contains('*'), "{name}");
            assert!(site["x"].as_u64().unwrap() < 960, "{name}");
            assert!(site["y"].as_u64().unwrap() < 540, "{name}");
            assert!(site["builtYear"].as_i64().is_some(), "{name}");
            assert!(
                site["endedYear"].is_null() || site["endedYear"].as_i64().is_some(),
                "{name}"
            );
            assert!(site["points"].as_array().unwrap().is_empty(), "{name}");
        }
        total += seen.sites.len();
    }
    assert!(total >= 3, "only {total} aqueducts across three worlds");
}

#[test]
fn the_same_seed_builds_the_same_aqueducts() {
    let a = run(1);
    let b = run(1);
    assert!(!a.sites.is_empty());
    assert_eq!(a, b);
}
