//! 0742: an empire at war with a tribe, or with a realm far behind it, calls it barbarian in its own annals.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn proud_realms_call_their_enemies_barbarians() {
    let mut told = Vec::new();
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        for _ in 0..4_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if text.contains("barbarian") {
                    assert_eq!(note["civs"].as_array().unwrap().len(), 2, "{text}");
                    told.push(text.to_owned());
                }
            }
        }
    }
    eprintln!("{} barbarian lines, first: {:?}", told.len(), told.first());
    assert!(
        !told.is_empty(),
        "no realm looked down on another in two worlds"
    );
    let unique: std::collections::BTreeSet<_> = told.iter().collect();
    assert_eq!(unique.len(), told.len(), "the same line twice");
}
