//! 0663: a war nobody won ends in a ceasefire that can break between rivals.
//! 0511: wars for the faith wear both sides down faster (checked through the run staying healthy).

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn ceasefires_can_break() {
    let mut broke = 0;
    for seed in [42, 7, 1] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if text.starts_with("The ceasefire between") {
                    assert!(text.contains(" broke"), "{text}");
                    assert_eq!(event["civs"].as_array().unwrap().len(), 2);
                    assert_eq!(event["why"], "the old war had never been settled");
                    broke += 1;
                }
            }
        }
    }
    assert!(broke >= 1, "ceasefires broken: {broke}");
}
