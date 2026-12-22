//! Ocean currents: the seas and the climate they touch stay the same for a seed.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEA: u64 = 1;
const FROZEN: u8 = 4;
const ICE_AGE: u64 = 3;

/// What one run remembers: its sea routes, and each year's climate and frozen land.
#[derive(Debug, Default, PartialEq)]
struct Run {
    /// Sea routes by id, as flat point pairs.
    routes: BTreeMap<u64, Vec<i64>>,
    /// Year, era, temperature and count of frozen regions.
    years: Vec<(i64, u64, f64, usize)>,
}

fn run(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut run = Run::default();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for route in changes["routes"].as_array().unwrap() {
            if route["kind"].as_u64() != Some(SEA) {
                continue;
            }
            let points: Vec<i64> = route["points"]
                .as_array()
                .unwrap()
                .iter()
                .map(|p| p.as_i64().unwrap())
                .collect();
            run.routes.insert(route["id"].as_u64().unwrap(), points);
        }
        let climate = &changes["climate"];
        let frozen = (1..sim.owners().len())
            .filter(|&r| sim.land(r).2 & FROZEN != 0)
            .count();
        run.years.push((
            i64::from(sim.year()),
            climate["era"].as_u64().unwrap(),
            climate["temperature"].as_f64().unwrap(),
            frozen,
        ));
    }
    run
}

#[test]
fn the_same_seed_keeps_the_same_seas_and_winters() {
    let first = run(42);
    assert!(!first.routes.is_empty(), "no sea routes at all");
    // The currents and the climate they warm leave no room for chance.
    assert_eq!(first, run(42));
    // The run is worth checking: the climate turned, and an ice age froze land.
    let eras: BTreeSet<u64> = first.years.iter().map(|y| y.1).collect();
    assert!(eras.len() > 1, "the climate never changed");
    if eras.contains(&ICE_AGE) {
        assert!(
            first.years.iter().any(|&(_, _, _, frozen)| frozen > 0),
            "the ice age froze nothing"
        );
    }
}
