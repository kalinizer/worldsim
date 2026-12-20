//! 0675 and 0354: each realm keeps a record of its war weariness and treasury, decade by decade. Wars between
//! realms start late in the tribal ages, so the run is long.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn realms_remember_how_tired_of_war_they_were() {
    let mut sim = Sim::new(42);
    let mut ids = std::collections::BTreeSet::new();
    for _ in 0..4_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            ids.insert(civ["id"].as_u64().unwrap() as u16);
        }
    }
    let mut tired = 0;
    for id in ids {
        let detail: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
        if detail.is_null() {
            continue;
        }
        let people = detail["populationHistory"].as_array().unwrap();
        let weary = detail["wearinessHistory"].as_array().unwrap();
        assert_eq!(
            people.len(),
            weary.len(),
            "realm {id}: one weariness per decade"
        );
        assert!(weary.iter().all(|w| w.as_u64().unwrap() <= 100));
        let purse = detail["treasuryHistory"].as_array().unwrap();
        assert_eq!(
            people.len(),
            purse.len(),
            "realm {id}: one treasury per decade"
        );
        if weary.iter().any(|w| w.as_u64().unwrap() >= 30) {
            tired += 1;
        }
    }
    assert!(tired > 0, "no realm ever grew tired of war");
}
