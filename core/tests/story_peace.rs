//! 0816, 0669, 0630: long peace celebrated, parades in golden ages, battlefields named.

use serde_json::Value;
use std::collections::BTreeSet;
use world_sim_core::Sim;

#[test]
fn peace_parades_and_fields_are_told() {
    let (mut peace, mut parades, mut fields) = (0, 0, 0);
    let mut field_places = BTreeSet::new();
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                assert!(!text.starts_with(char::is_lowercase), "{text}");
                if text.contains("without war") || text.contains("last went to war") {
                    peace += 1;
                } else if text.contains("paraded") || text.contains("marched its soldiers") {
                    parades += 1;
                } else if text.contains("Field") || text.contains("Bone Meadow") {
                    assert!(!text.contains("the The "), "{text}");
                    assert!(
                        field_places.insert((seed, note["region"].as_u64().unwrap())),
                        "one name per field: {text}"
                    );
                    fields += 1;
                }
            }
        }
    }
    assert!(peace >= 2, "long peace: {peace}");
    assert!(parades >= 2, "parades: {parades}");
    assert!(fields >= 2, "fields: {fields}");
}
