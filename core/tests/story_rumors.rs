//! 0824: news of a great fall reaches far lands late and a little wrong.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn far_news_arrives_late() {
    let mut told = 0;
    for seed in [42, 7, 1] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if text.contains("not quite right") || text.contains("in truth fallen") {
                    println!("{} {text}", note["year"]);
                    let civs = note["civs"].as_array().unwrap();
                    assert_eq!(civs.len(), 2, "{text}");
                    assert_ne!(civs[0], civs[1], "{text}");
                    told += 1;
                }
            }
        }
    }
    assert!(told >= 2, "rumors told: {told}");
}
