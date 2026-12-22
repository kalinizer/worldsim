//! A rebel province may join a neighbouring realm instead of crowning its own ruler.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::{Sim, contract};

/// The reasons `unrest.rs` gives when a rebel province joins a neighbour.
const JOINED: [&str; 3] = [
    "a kindred neighbour and an old enemy",
    "a neighbour of the same people",
    "a neighbour at war with its ruler",
];

/// The reasons it gives when the province crowns a ruler of its own.
const RAISED: [&str; 2] = [
    "a province too far from its rulers",
    "hunger and anger at the capital",
];

/// One world to 2,500 CE. Returns how many revolts joined a neighbour and how many raised
/// a new realm, checking every join as it happens.
fn scan(seed: u32) -> (usize, usize) {
    let mut sim = Sim::new(seed);
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut settlements: BTreeMap<u64, Value> = BTreeMap::new();
    let (mut joined, mut raised) = (0, 0);
    let mut last_event = 0;
    for _ in 0..5_500 {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for settlement in changes["settlements"].as_array().unwrap() {
            settlements.insert(settlement["id"].as_u64().unwrap(), settlement.clone());
        }
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        for event in changes["events"].as_array().unwrap() {
            let id = event["id"].as_u64().unwrap();
            assert!(
                id > last_event,
                "seed {seed}, year {year}: event ids went backwards"
            );
            last_event = id;
            if event["type"].as_u64() != Some(u64::from(contract::event::COLLAPSE)) {
                continue;
            }
            let why = event["why"].as_str().unwrap_or("");
            if RAISED.contains(&why) {
                raised += 1;
                continue;
            }
            if !JOINED.contains(&why) {
                continue;
            }
            joined += 1;
            let text = event["text"].as_str().unwrap();
            let at = format!("seed {seed}, year {year}: {text}");
            assert_eq!(event["major"], true, "{at}");
            assert!(text.chars().count() <= 120, "{at}");
            assert!(text.ends_with('.'), "{at}");
            assert_eq!(text.matches('*').count() % 2, 0, "{at}");
            assert!(!text.contains("**") && !text.contains("  "), "{at}");
            assert!(!text.contains('\u{2014}'), "{at}");
            let cause = event["cause"].as_u64().unwrap_or(0);
            assert!(cause == 0 || cause < id, "{at}: bad cause {cause}");
            let named: Vec<u64> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|civ| civ.as_u64().unwrap())
                .collect();
            assert_eq!(named.len(), 2, "{at}");
            let (realm, overlord) = (named[0], named[1]);
            assert_ne!(realm, overlord, "{at}");
            for civ in [realm, overlord] {
                let record = civs
                    .get(&civ)
                    .unwrap_or_else(|| panic!("{at}: unknown civ {civ}"));
                assert!(record["endedYear"].is_null(), "{at}: named a dead civ");
                assert!(record["stage"].as_u64().unwrap() > 0, "{at}: named a tribe");
            }
            let region = event["region"].as_u64().unwrap() as usize;
            assert_eq!(
                u64::from(sim.owners()[region]),
                realm,
                "{at}: the province did not join the realm"
            );
            let town = settlements
                .values()
                .find(|town| {
                    town["region"].as_u64() == Some(region as u64) && town["endedYear"].is_null()
                })
                .unwrap_or_else(|| panic!("{at}: no town in the rebel region"));
            assert_eq!(town["civ"], realm, "{at}: the town kept its old ruler");
        }
    }
    (joined, raised)
}

#[test]
fn rebels_sometimes_join_a_neighbour_and_sometimes_raise_a_realm() {
    let mut counts = Vec::new();
    for seed in [2, 3, 7, 42] {
        counts.push((seed, scan(seed)));
    }
    let joined: usize = counts.iter().map(|&(_, (joined, _))| joined).sum();
    let raised: usize = counts.iter().map(|&(_, (_, raised))| raised).sum();
    assert!(joined > 0, "no rebels joined a neighbour: {counts:?}");
    assert!(raised > 0, "no rebels raised a realm: {counts:?}");
}

#[test]
fn joining_a_neighbour_keeps_history_deterministic() {
    let (mut a, mut b) = (Sim::new(3), Sim::new(3));
    for _ in 0..5_500 {
        a.tick();
        b.tick();
        a.take_changes_json();
        b.take_changes_json();
        assert_eq!(a.state_hash(), b.state_hash());
    }
}
