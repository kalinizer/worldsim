//! Volcanoes, earthquakes, waves and plagues, seen only through the public interface.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const PLAGUE: u8 = 2;
const ASH: u8 = 128;
const VOLCANO: u64 = 6;
const DISASTER: u64 = 6;

fn is_great_plague_start(text: &str) -> bool {
    ["broke out in", "began in", "took hold as"]
        .iter()
        .any(|part| text.contains(part))
}

struct Findings {
    great_plagues: usize,
    disasters: usize,
    volcanoes: usize,
    locusts: usize,
}

fn watch(seed: u32) -> Findings {
    let mut sim = Sim::new(seed);
    let regions = sim.owners().len();
    let mut sick_years = vec![0u32; regions];
    let mut ash_years = vec![0u32; regions];
    let mut totals: Vec<f64> = Vec::new();
    let mut volcanoes: BTreeMap<u64, bool> = BTreeMap::new();
    let mut found = Findings {
        great_plagues: 0,
        disasters: 0,
        volcanoes: 0,
        locusts: 0,
    };
    for _ in 0..YEARS {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for site in changes["sites"].as_array().unwrap() {
            if site["kind"] == VOLCANO {
                volcanoes.insert(site["id"].as_u64().unwrap(), site["endedYear"].is_null());
            }
        }
        for event in changes["events"].as_array().unwrap() {
            if event["type"] == DISASTER {
                let text = event["text"].as_str().unwrap();
                found.disasters += 1;
                found.great_plagues += usize::from(is_great_plague_start(text));
                found.locusts += usize::from(text.contains("locust"));
            }
        }
        for region in 1..regions {
            let (_, _, state, _) = sim.land(region);
            for (bit, years, longest) in [(PLAGUE, &mut sick_years, 5), (ASH, &mut ash_years, 8)] {
                years[region] = if state & bit != 0 {
                    years[region] + 1
                } else {
                    0
                };
                assert!(
                    years[region] <= longest,
                    "seed {seed}, year {year}: region {region} stuck with bit {bit}"
                );
            }
        }
        totals.push(sim.populations().iter().map(|&p| f64::from(p)).sum());
        let now = totals.len() - 1;
        if now >= 20 && totals[now - 20] > 50_000.0 {
            assert!(
                totals[now] > 0.55 * totals[now - 20],
                "seed {seed}, year {year}: population fell from {} to {}",
                totals[now - 20],
                totals[now]
            );
        }
    }
    assert!(
        volcanoes.len() >= 5,
        "seed {seed}: {} volcanoes",
        volcanoes.len()
    );
    assert!(
        volcanoes.len() <= 9,
        "seed {seed}: {} volcanoes",
        volcanoes.len()
    );
    assert!(
        volcanoes.values().all(|&standing| standing),
        "a volcano ended"
    );
    found.volcanoes = volcanoes.len();
    // After the last year, nothing may stay sick for long: the bits were checked above.
    found
}

#[test]
fn seed_1_is_a_healthy_world_of_disasters() {
    check(1);
}

#[test]
fn seed_2_is_a_healthy_world_of_disasters() {
    check(2);
}

#[test]
fn seed_3_is_a_healthy_world_of_disasters() {
    check(3);
}

fn check(seed: u32) {
    let found = watch(seed);
    assert!(
        found.great_plagues >= 2,
        "seed {seed}: {} great plagues",
        found.great_plagues
    );
    assert!(found.volcanoes >= 5);
    assert!(
        found.locusts >= 1,
        "seed {seed}: no locust swarm in {YEARS} years"
    );
    // Climate writes disasters too, so only a loose bound is safe.
    assert!(
        found.disasters >= 30,
        "seed {seed}: {} events",
        found.disasters
    );
}

#[test]
fn the_same_seed_gives_the_same_plagues() {
    let tell = |seed: u32| {
        let mut sim = Sim::new(seed);
        let mut told = Vec::new();
        for _ in 0..2_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                if event["type"] == DISASTER {
                    told.push(event.to_string());
                }
            }
        }
        (told, sim.state_hash())
    };
    let (first, hash) = tell(4);
    assert!(first.iter().any(|e| e.contains("broke out in")
        || e.contains("began in")
        || e.contains("took hold as")));
    assert_eq!((first, hash), tell(4));
}
