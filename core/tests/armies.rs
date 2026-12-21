//! 0622: armies in the field are sent to the page while wars run.

use serde_json::Value;
use std::collections::BTreeMap;
use world_sim_core::Sim;

#[test]
fn armies_march_while_wars_run() {
    let mut seen = 0;
    let mut kinds = [0u32; 6];
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        let mut owner_of: BTreeMap<u64, (u64, u64)> = BTreeMap::new();
        for _ in 0..4_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            let Some(armies) = changes["armies"].as_array() else {
                continue;
            };
            for army in armies {
                seen += 1;
                let id = army["id"].as_u64().unwrap();
                let side = (
                    army["civ"].as_u64().unwrap(),
                    army["enemy"].as_u64().unwrap(),
                );
                assert_ne!(side.0, side.1, "an army fights someone else");
                // An id always belongs to the same side of the same war.
                assert_eq!(
                    *owner_of.entry(id).or_insert(side),
                    side,
                    "ids are never reused"
                );
                let strength = army["strength"].as_f64().unwrap();
                assert!(
                    strength > 0.0 && strength <= 1.0 + 1e-6,
                    "strength {strength}"
                );
                kinds[army["kind"].as_u64().unwrap() as usize] += 1;
                assert!(army["region"].as_u64().unwrap() > 0);
                assert!(army["toward"].as_u64().unwrap() > 0);
            }
        }
    }
    assert!(seen > 100, "armies took the field: {seen}");
    assert!(
        kinds[0] + kinds[1] > 0 && kinds[2] > 0,
        "foot or riders, and sieges: {kinds:?}"
    );
}

#[test]
fn armies_do_not_change_history() {
    let mut a = Sim::new(42);
    let mut b = Sim::new(42);
    for _ in 0..1_500 {
        a.tick();
        b.tick();
        // Only one side reads its changes, so the army list is built for one run only.
        let _ = a.take_changes_json();
    }
    assert_eq!(a.state_hash(), b.state_hash());
}
