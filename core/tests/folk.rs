//! Peoples: every region has one, they split, rename towns and migrate.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [3, 42, 2024];

#[derive(Default)]
struct Report {
    folks_at_start: usize,
    ever: usize,
    most_alive: usize,
    splits: usize,
    renamings: usize,
    folk_events: usize,
}

fn id(record: &Value) -> u64 {
    record["id"].as_u64().unwrap()
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut folks: BTreeMap<u64, Value> = BTreeMap::new();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut names: BTreeMap<u64, usize> = BTreeMap::new();
    let mut report = Report::default();
    for step in 0..=YEARS {
        if step > 0 {
            sim.tick();
        }
        let year = i64::from(sim.year());
        let at = format!("seed {seed}, year {year}");
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for folk in changes["folks"].as_array().unwrap() {
            if folk["parent"] != 0 {
                if !folks.contains_key(&id(folk)) {
                    report.splits += 1;
                }
                let name = folk["name"].as_str().unwrap();
                let ok = name.len() >= 3
                    && name.len() <= 12
                    && name.chars().next().unwrap().is_ascii_uppercase()
                    && name.chars().skip(1).all(|c| c.is_ascii_lowercase());
                assert!(ok || folks.contains_key(&id(folk)), "{at}: bad name {name}");
            }
            folks.insert(id(folk), folk.clone());
        }
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(id(civ), civ.clone());
        }
        for town in changes["settlements"].as_array().unwrap() {
            names.insert(id(town), town["formerNames"].as_array().unwrap().len());
        }
        if step == 0 {
            report.folks_at_start = folks.len();
        }
        report.ever = folks.len();
        let living: BTreeSet<u64> = folks
            .values()
            .filter(|f| f["endedYear"].is_null())
            .map(id)
            .collect();
        report.most_alive = report.most_alive.max(living.len());

        let mut held = BTreeSet::new();
        for region in 1..sim.owners().len() {
            let folk = u64::from(sim.land(region).1);
            assert!(
                living.contains(&folk),
                "{at}: region {region} has folk {folk}"
            );
            held.insert(folk);
        }
        assert_eq!(held, living, "{at}: a living folk holds no land");
        for civ in civs.values().filter(|c| c["endedYear"].is_null()) {
            if civ["foundedYear"].as_i64().unwrap() < year {
                let folk = civ["folk"].as_u64().unwrap();
                assert!(
                    living.contains(&folk),
                    "{at}: {} has folk {folk}",
                    civ["name"]
                );
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if text.contains("speakers") || text.contains("migration") {
                report.folk_events += 1;
            }
        }
    }
    report.renamings = names.values().sum();
    report
}

#[test]
fn peoples_hold_the_land_and_change() {
    for seed in SEEDS {
        let report = run(seed);
        println!(
            "seed {seed}: start {}, ever {}, most alive {}, splits {}, renamings {}",
            report.folks_at_start, report.ever, report.most_alive, report.splits, report.renamings
        );
        assert!(
            (8..=14).contains(&report.folks_at_start),
            "seed {seed}: {}",
            report.folks_at_start
        );
        assert!(
            (25..=60).contains(&report.ever),
            "seed {seed}: {}",
            report.ever
        );
        assert!(report.most_alive <= 30, "seed {seed}");
        assert!(report.splits >= 3, "seed {seed}: {} splits", report.splits);
        assert!(
            report.renamings >= 8,
            "seed {seed}: {} renamings",
            report.renamings
        );
    }
}
