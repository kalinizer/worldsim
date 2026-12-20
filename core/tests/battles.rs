//! 0574: towns taken in war become named fights, and great realms' generals are remembered
//! for winning them.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn wars_have_named_battles_and_famous_generals() {
    let mut sim = Sim::new(42);
    let mut events = BTreeSet::new();
    let (mut battles, mut last_id, mut legends) = (0, 0, 0);
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            events.insert(event["id"].as_u64().unwrap());
        }
        for battle in changes["battles"].as_array().unwrap() {
            let id = battle["id"].as_u64().unwrap();
            assert!(id > last_id, "battle ids only grow");
            last_id = id;
            let name = battle["name"].as_str().unwrap();
            assert!(
                ["The Battle of ", "The Siege of ", "The Fall of "]
                    .iter()
                    .any(|start| name.starts_with(start)),
                "{name}"
            );
            assert!(
                events.contains(&battle["event"].as_u64().unwrap()),
                "{name} has its event"
            );
            assert_ne!(battle["winner"], battle["loser"]);
            battles += 1;
        }
        for note in changes["story"]["notes"].as_array().unwrap() {
            let text = note["text"].as_str().unwrap();
            if note["kind"] == 4
                && (text.contains("Battle of")
                    || text.contains("Siege of")
                    || text.contains("Fall of"))
            {
                assert!(!note["persons"].as_array().unwrap().is_empty(), "{text}");
                legends += 1;
            }
        }
    }
    assert!(battles >= 20, "only {battles} named battles");
    assert!(
        legends >= 2,
        "only {legends} generals remembered for battles"
    );
}
