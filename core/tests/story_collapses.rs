//! 0768: a systems collapse, several neighbors falling in one generation, is named in the story.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn several_falls_in_one_generation_are_named() {
    let mut told = Vec::new();
    for seed in [42, 7, 1234] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if text.contains("old order ended") || text.contains("came apart") {
                    assert!(note["civs"].as_array().unwrap().len() >= 3, "{text}");
                    assert!(text.matches('*').count() >= 6, "names three realms: {text}");
                    told.push((seed, sim.year(), text.to_owned()));
                }
            }
        }
    }
    for (seed, year, text) in &told {
        eprintln!("{seed} {year}: {text}");
    }
    assert!(!told.is_empty(), "no systems collapse in three worlds");
    // Never twice within 150 years in one world.
    for pair in told.windows(2) {
        if pair[0].0 == pair[1].0 {
            assert!(pair[1].1 - pair[0].1 >= 150, "{pair:?}");
        }
    }
}
