//! Bridges: where a road crosses a river at a town, a bridge is recorded and
//! its crossing is made cheap.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const MONUMENT: u64 = 9;
const YEARS: u32 = 5_500;
/// Matches MOST_BRIDGES in works.rs.
const MOST_BRIDGES: usize = 16;

#[derive(Debug, PartialEq)]
struct Seen {
    bridges: Vec<Value>,
    events: Vec<String>,
    epochs: usize,
    hash: String,
}

fn run(seed: u32) -> Seen {
    let mut sim = Sim::new(seed);
    let mut sites = BTreeMap::new();
    let mut towns = BTreeMap::new();
    let mut civs = BTreeMap::new();
    let mut events = Vec::new();
    let mut epochs = 0;
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for s in changes["settlements"].as_array().unwrap() {
            towns.insert(s["id"].as_u64().unwrap(), s.clone());
        }
        for c in changes["civs"].as_array().unwrap() {
            civs.insert(c["id"].as_u64().unwrap(), c.clone());
        }
        for site in changes["sites"].as_array().unwrap() {
            if site["kind"].as_u64() == Some(MONUMENT)
                && site["name"]
                    .as_str()
                    .is_some_and(|name| name.contains("Bridge"))
            {
                sites.insert(site["id"].as_u64().unwrap(), site.clone());
            }
        }
        for event in changes["events"].as_array().unwrap() {
            if event["why"] != "roads needed to cross the river" {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            assert!(text.contains("Bridge"), "{text}");
            assert!(text.chars().count() <= 120, "too long: {text}");
            assert!(text.ends_with('.'), "no stop: {text}");
            assert_eq!(text.matches('*').count() % 2, 0, "stars: {text}");
            assert!(!text.contains("**") && !text.contains("  "), "{text}");
            assert!(!text.contains('\u{2014}'), "em dash: {text}");
            assert_eq!(event["type"], 8, "{text}");
            assert!(!event["civs"].as_array().unwrap().is_empty(), "{text}");
            if event["epoch"] == true {
                assert_eq!(event["major"], true, "{text}");
                epochs += 1;
            }
            events.push(text.to_owned());
        }
    }
    // Every bridge belongs to a living realm and stands in a town's land that
    // already existed when it was built.
    for site in sites.values() {
        let region = site["region"].as_u64().unwrap();
        let year = site["builtYear"].as_i64().unwrap();
        assert!(
            civs.contains_key(&site["civ"].as_u64().unwrap()),
            "{}: no realm",
            site["name"]
        );
        assert!(
            towns.values().any(|t| {
                t["region"].as_u64() == Some(region)
                    && t["foundedYear"].as_i64().unwrap() <= year
                    && t["endedYear"].as_i64().is_none_or(|end| end > year)
            }),
            "{}: no town at region {region} in {year}",
            site["name"]
        );
    }
    Seen {
        bridges: sites.into_values().collect(),
        events,
        epochs,
        hash: sim.state_hash(),
    }
}

#[test]
fn bridges_are_built_at_towns_and_read_well() {
    let mut total = 0;
    for seed in [1, 2, 3] {
        let seen = run(seed);
        assert!(!seen.bridges.is_empty(), "seed {seed}: no bridges");
        assert!(
            seen.bridges.len() <= MOST_BRIDGES,
            "seed {seed}: {} bridges",
            seen.bridges.len()
        );
        // A bridge begun in the last years may still be under way.
        assert!(
            seen.events.len() + 1 >= seen.bridges.len() && seen.events.len() <= seen.bridges.len(),
            "seed {seed}: {} events for {} bridges",
            seen.events.len(),
            seen.bridges.len()
        );
        assert!(
            seen.epochs >= 1,
            "seed {seed}: the first bridge is no epoch"
        );
        for site in &seen.bridges {
            let name = site["name"].as_str().unwrap();
            assert!(name.contains("Bridge") && !name.contains('*'), "{name}");
            assert!(site["x"].as_u64().unwrap() < 960, "{name}");
            assert!(site["y"].as_u64().unwrap() < 540, "{name}");
            assert!(site["builtYear"].as_i64().is_some(), "{name}");
            let points = site["points"].as_array().unwrap();
            assert!(!points.is_empty() && points.len() % 2 == 0, "{name}");
            for p in points.chunks(2) {
                assert!(p[0].as_u64().unwrap() < 960, "{name}");
                assert!(p[1].as_u64().unwrap() < 540, "{name}");
            }
        }
        println!(
            "seed {seed}: {} bridges, {} events, {} epochs",
            seen.bridges.len(),
            seen.events.len(),
            seen.epochs
        );
        total += seen.bridges.len();
    }
    assert!(total >= 3, "only {total} bridges across three worlds");
}

#[test]
fn the_same_seed_builds_the_same_bridges() {
    let a = run(1);
    let b = run(1);
    assert!(!a.bridges.is_empty());
    assert_eq!(a, b);
}
