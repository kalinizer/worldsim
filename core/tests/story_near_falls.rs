//! 0814: the story recalls how close a realm came to falling, once it is strong again.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn near_falls_are_recalled() {
    let mut told = 0;
    for seed in [42, 7, 1, 3] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if text.contains("nearly fallen")
                    || text.contains("close it came")
                    || text.contains("nearly fallen in")
                {
                    println!("{} {text}", note["year"]);
                    assert_eq!(note["kind"], 6, "{text}");
                    told += 1;
                }
            }
        }
    }
    assert!(told >= 1, "near falls recalled: {told}");
}
