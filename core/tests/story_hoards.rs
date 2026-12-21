//! 0363: coin hoards buried in named fights are dug up centuries later.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn old_hoards_are_found() {
    let mut found = 0;
    for seed in [42, 7, 1] {
        let mut sim = Sim::new(seed);
        let mut last = i64::MIN / 2;
        for _ in 0..5_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if !text.contains("coins of") {
                    continue;
                }
                println!("{} {text}", note["year"]);
                let year = note["year"].as_i64().unwrap();
                assert!(year - last >= 60, "spaced out: {text}");
                assert!(!text.contains("the The "), "{text}");
                last = year;
                found += 1;
            }
        }
    }
    assert!(found >= 2, "hoards found: {found}");
}
