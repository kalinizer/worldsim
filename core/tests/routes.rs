//! Routes: valid points, no dead ends, caps and counts. Sea paths on water
//! are checked in a unit test inside `routes.rs`, which can see the map.

use std::{collections::BTreeMap, time::Instant};

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [3, 42, 77];

fn num(v: &Value, key: &str) -> i64 {
    v[key].as_i64().unwrap()
}

#[test]
fn routes_hold_their_rules() {
    let mut slowest = (0.0f64, 0);
    for seed in SEEDS {
        let mut sim = Sim::new(seed);
        let mut routes: BTreeMap<i64, Value> = BTreeMap::new();
        let mut settlements: BTreeMap<i64, Value> = BTreeMap::new();
        let (mut first_rail, mut first_industrial) = (None, None);
        let (mut at_1000, mut at_2200, mut best_open) = (0, 0, 0);
        let mut events = 0;
        for _ in 0..5_500 {
            let start = Instant::now();
            sim.tick();
            let took = start.elapsed().as_secs_f64() * 1000.0;
            if took > slowest.0 {
                slowest = (took, sim.year());
            }
            let year = i64::from(sim.year());
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for s in changes["settlements"].as_array().unwrap() {
                settlements.insert(num(s, "id"), s.clone());
            }
            for civ in changes["civs"].as_array().unwrap() {
                if num(civ, "age") >= 4 && first_industrial.is_none() {
                    first_industrial = Some(year);
                }
            }
            events += changes["events"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|e| {
                    e["type"] == 8 && e["text"].as_str().unwrap().contains("rail")
                        || e["text"].as_str().unwrap().contains("road")
                        || e["text"].as_str().unwrap().contains("route")
                })
                .count();
            for r in changes["routes"].as_array().unwrap() {
                let pts: Vec<i64> = r["points"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|p| p.as_i64().unwrap())
                    .collect();
                let n = pts.len() / 2;
                assert!((4..=40).contains(&n), "seed {seed}: {n} points");
                assert!(pts.chunks(2).all(|p| p[0] < 960 && p[1] < 540));
                let (a, b) = (&settlements[&num(r, "from")], &settlements[&num(r, "to")]);
                assert_eq!(
                    (pts[0], pts[1], pts[pts.len() - 2], pts[pts.len() - 1]),
                    (num(a, "x"), num(a, "y"), num(b, "x"), num(b, "y"))
                );
                if num(r, "kind") == 2 && first_rail.is_none() {
                    first_rail = Some(year);
                }
                assert!((1..=5).contains(&num(r, "traffic")));
                routes.insert(num(r, "id"), r.clone());
            }
            let open: Vec<&Value> = routes
                .values()
                .filter(|r| r["closedYear"].is_null())
                .collect();
            best_open = best_open.max(open.len());
            assert!(
                open.len() <= 130,
                "seed {seed}, year {year}: {} open",
                open.len()
            );
            for r in &open {
                for end in ["from", "to"] {
                    let s = &settlements[&num(r, end)];
                    let gone = s["endedYear"].as_i64().is_some_and(|y| y < year);
                    assert!(!gone, "seed {seed}, year {year}: open route to a dead town");
                }
            }
            if year == 1000 {
                at_1000 = open.len();
            }
            if year == 2200 {
                at_2200 = open.len();
            }
        }
        println!(
            "seed {seed}: open 1000 CE {at_1000}, 2200 CE {at_2200}, peak {best_open}, route events {events}"
        );
        assert!(at_1000 >= 10, "seed {seed}: {at_1000} open in 1000 CE");
        assert!(at_2200 >= 30, "seed {seed}: {at_2200} open in 2200 CE");
        if let (Some(rail), Some(ind)) = (first_rail, first_industrial) {
            assert!(
                rail >= ind,
                "seed {seed}: rail in {rail}, industrial in {ind}"
            );
        }
    }
    println!("slowest tick {:.2} ms in {}", slowest.0, slowest.1);
    if !cfg!(debug_assertions) {
        // The whole tick, every system included, on a busy machine.
        assert!(slowest.0 < 15.0);
    }
}
