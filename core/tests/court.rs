//! 0587, 0539: a realm's court, or a tribe's council of elders, has names that stay the same
//! through one reign.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn courts_have_names_for_a_reign() {
    let mut sim = Sim::new(42);
    let mut ids = std::collections::BTreeSet::new();
    for _ in 0..2_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            ids.insert(civ["id"].as_u64().unwrap() as u16);
        }
    }
    let (mut courts, mut elders) = (0, 0);
    for &id in &ids {
        let first: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
        if first.is_null() {
            continue;
        }
        let again: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
        assert_eq!(
            first["court"], again["court"],
            "the same court when asked twice"
        );
        let court = first["court"].as_array().unwrap();
        if court.is_empty() {
            continue;
        }
        courts += 1;
        let first = court[0].as_str().unwrap();
        if first.starts_with("Elder ") {
            elders += 1;
            assert_eq!(court.len(), 3, "three elders");
            continue;
        }
        assert!(first.starts_with("Chancellor "), "{first}");
        assert!(court.len() <= 3);
    }
    assert!(courts >= 3, "realms with a court: {courts}");
    assert!(elders >= 1, "tribes with elders: {elders}");
}
