//! 0839: chapters are signed by a chronicler of the time.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn chapters_name_their_chronicler() {
    let mut sim = Sim::new(42);
    let (mut chapters, mut signed) = (0, 0);
    for _ in 0..4_000 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for chapter in changes["story"]["chapters"].as_array().unwrap() {
            chapters += 1;
            let summary = chapter["summary"].as_array().unwrap();
            assert!(summary.len() <= 6, "at most six lines");
            if summary
                .iter()
                .any(|line| line.as_str().unwrap().starts_with("So it was written by "))
            {
                signed += 1;
            }
        }
    }
    assert!(chapters >= 30);
    // Tribal centuries have no thinkers or artists yet, so only later chapters are signed.
    assert!(signed >= 5, "signed chapters: {signed} of {chapters}");
}
