//! Clocks enter the discoveries in order and are told in the world's log.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const DISCOVERY: u64 = 3;
const COMPASS: &str = "steer by compass";
const CLOCKS: &str = "order the day by clocks";
const PRINTING: &str = "print books with movable type";

struct Seen {
    compass: Vec<Value>,
    clocks: Vec<Value>,
    printing: Vec<Value>,
}

fn run(seed: u32) -> Seen {
    let mut sim = Sim::new(seed);
    let mut seen = Seen {
        compass: Vec::new(),
        clocks: Vec::new(),
        printing: Vec::new(),
    };
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["type"].as_u64() != Some(DISCOVERY) {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            if text.contains(COMPASS) {
                seen.compass.push(event.clone());
            }
            if text.contains(CLOCKS) {
                seen.clocks.push(event.clone());
            }
            if text.contains(PRINTING) {
                seen.printing.push(event.clone());
            }
        }
    }
    seen
}

fn by_civ(events: &[Value]) -> BTreeMap<u64, u64> {
    let mut found = BTreeMap::new();
    for event in events {
        let id = event["id"].as_u64().unwrap();
        for civ in event["civs"].as_array().unwrap() {
            found.entry(civ.as_u64().unwrap()).or_insert(id);
        }
    }
    found
}

#[test]
fn clocks_are_discovered_and_logged_sparingly() {
    for seed in [2, 3, 5] {
        let seen = run(seed);
        assert!(
            !seen.clocks.is_empty(),
            "seed {seed}: clocks were never discovered"
        );
        assert!(
            seen.clocks.len() <= 3,
            "seed {seed}: {} clock events",
            seen.clocks.len()
        );
        for (index, event) in seen.clocks.iter().enumerate() {
            let text = event["text"].as_str().unwrap();
            assert!(text.chars().count() <= 120, "seed {seed}: {text}");
            assert!(text.ends_with('.'), "seed {seed}: {text}");
            assert!(
                text.contains('*') && !text.contains("**"),
                "seed {seed}: {text}"
            );
            assert!(
                !text.contains("  ") && !text.contains('\u{2014}'),
                "seed {seed}: {text}"
            );
            assert!(
                !event["civs"].as_array().unwrap().is_empty(),
                "seed {seed}: {text}"
            );
            let ending = if index == 0 {
                format!(" was the first to {CLOCKS}.")
            } else {
                format!(" learned to {CLOCKS}.")
            };
            assert!(text.ends_with(&ending), "seed {seed}: {text}");
            assert_eq!(
                event["major"].as_bool().unwrap(),
                index == 0,
                "seed {seed}: {text}"
            );
        }
        for pair in seen.clocks.windows(2) {
            assert!(
                pair[0]["id"].as_u64() < pair[1]["id"].as_u64(),
                "seed {seed}: clock events out of order"
            );
        }
    }
}

#[test]
fn clocks_come_after_compass_and_before_printing() {
    let mut compared = 0;
    for seed in [2, 5] {
        let seen = run(seed);
        let compass = by_civ(&seen.compass);
        let clocks = by_civ(&seen.clocks);
        let printing = by_civ(&seen.printing);
        for (&civ, &clock_id) in &clocks {
            if let Some(&compass_id) = compass.get(&civ) {
                assert!(
                    compass_id < clock_id,
                    "seed {seed}: civ {civ} got clocks before compass"
                );
                compared += 1;
            }
            if let Some(&printing_id) = printing.get(&civ) {
                assert!(
                    clock_id < printing_id,
                    "seed {seed}: civ {civ} got clocks after printing"
                );
                compared += 1;
            }
        }
    }
    assert!(
        compared > 0,
        "no realm logged clocks alongside compass or printing"
    );
}
