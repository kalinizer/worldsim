//! 0090: a written-down drought is written down again when the rains return, linked to its start.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn droughts_are_logged_when_they_end() {
    let mut started = BTreeMap::new();
    let mut ended = 0;
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        for _ in 0..3_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for e in changes["events"].as_array().unwrap() {
                let why = e["why"].as_str().unwrap_or("");
                let id = e["id"].as_u64().unwrap();
                if why.starts_with("rain failed for ") {
                    started.insert((seed, id), e["year"].as_i64().unwrap());
                }
                if why == "the rains returned" {
                    let cause = e["cause"].as_u64().expect("an end points to its start");
                    let began = started
                        .get(&(seed, cause))
                        .expect("the start was written first");
                    let years = e["year"].as_i64().unwrap() - began;
                    assert!((3..=10).contains(&years), "a drought of {years} years");
                    ended += 1;
                }
            }
        }
    }
    eprintln!("{} droughts began, {ended} were seen to end", started.len());
    assert!(ended > 0, "no drought was seen to end");
}
