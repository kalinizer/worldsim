//! 0499: each new faith gets holy days and a way of counting years, told once.

use serde_json::Value;
use std::collections::BTreeSet;
use world_sim_core::Sim;

#[test]
fn faiths_keep_calendars() {
    let (mut told, mut sacred) = (0, 0);
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        let mut faiths = BTreeSet::new();
        for _ in 0..3_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if text.contains(" is sacred") || text.contains(" holy;") {
                    assert!(text.len() <= 160, "{text}");
                    sacred += 1;
                    continue;
                }
                if !text.contains("count")
                    || !(text.contains("holy days") || text.contains(" gather "))
                {
                    continue;
                }
                let faith = text.split('*').nth(1).unwrap().to_owned();
                assert!(faiths.insert(faith), "one calendar per faith: {text}");
                assert!(text.len() <= 160, "{text}");
                told += 1;
            }
        }
    }
    assert!(told >= 3, "calendars told: {told}");
    assert!(sacred >= 3, "sacred animals told: {sacred}");
}
