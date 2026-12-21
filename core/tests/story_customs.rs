//! 0433, 0461 and 0395: festivals with games after good years, and the script of the
//! first realms to keep written records.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn festivals_and_scripts_are_told() {
    let (mut festivals, mut scripts) = (0, 0);
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        let mut last_feast: std::collections::BTreeMap<String, i64> = Default::default();
        for _ in 0..5_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                let year = note["year"].as_i64().unwrap_or(0);
                if text.contains("drew great crowds")
                    || text.contains("held the") && text.contains("that year, with")
                {
                    festivals += 1;
                    let realm = text.split('*').nth(1).unwrap_or("").to_owned();
                    if let Some(&before) = last_feast.get(&realm) {
                        assert!(year - before >= 30, "festivals 30 years apart: {text}");
                    }
                    last_feast.insert(realm, year);
                    assert!(text.len() <= 160, "short enough: {text}");
                }
                if text.contains("wrote with") || text.contains("first records were kept") {
                    scripts += 1;
                }
            }
        }
    }
    assert!(festivals >= 10, "festivals told: {festivals}");
    assert!(scripts >= 2, "scripts told: {scripts}");
}
