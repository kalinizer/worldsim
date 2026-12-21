//! 0238: towns are known as capitals, holy cities, fortresses, trade cities and ports.

use serde_json::Value;
use std::collections::BTreeMap;
use world_sim_core::Sim;

#[test]
fn towns_have_roles() {
    let mut sim = Sim::new(42);
    let mut towns = std::collections::BTreeSet::new();
    let mut capitals: BTreeMap<u64, u64> = BTreeMap::new();
    for _ in 0..3_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for town in changes["settlements"].as_array().unwrap() {
            towns.insert(town["id"].as_u64().unwrap() as u16);
        }
        for civ in changes["civs"].as_array().unwrap() {
            capitals.insert(
                civ["id"].as_u64().unwrap(),
                civ["capital"].as_u64().unwrap(),
            );
        }
    }
    let mut seen: BTreeMap<String, u32> = BTreeMap::new();
    for id in towns {
        let detail: Value = serde_json::from_str(&sim.city_detail_json(id)).unwrap();
        if detail.is_null() {
            continue;
        }
        for role in detail["roles"].as_array().unwrap() {
            let role = role.as_str().unwrap().to_owned();
            if role == "capital" {
                assert!(
                    capitals.values().any(|&c| c == u64::from(id)),
                    "town {id} is someone's capital"
                );
            }
            *seen.entry(role).or_default() += 1;
        }
    }
    for role in ["capital", "trade city"] {
        assert!(
            seen.get(role).copied().unwrap_or(0) > 0,
            "some {role}: {seen:?}"
        );
    }
}
