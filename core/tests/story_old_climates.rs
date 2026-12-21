//! 0118: late realms find signs of climates long gone.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn industrial_scholars_read_old_climates() {
    let mut told = 0;
    for seed in [42, 7, 1] {
        let mut sim = Sim::new(seed);
        let mut last = i64::MIN / 2;
        for _ in 0..5_400 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if !text.contains("centuries before.") && !text.contains("centuries gone.") {
                    continue;
                }
                println!("{} {text}", note["year"]);
                let year = note["year"].as_i64().unwrap();
                assert!(year >= 1_000, "only late realms: {text}");
                assert!(year - last >= 40, "spaced out: {text}");
                assert!(!text.contains("some 0 centuries"), "{text}");
                last = year;
                told += 1;
            }
        }
    }
    assert!(told >= 1, "some world remembers an old climate");
}
