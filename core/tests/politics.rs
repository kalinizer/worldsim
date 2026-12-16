//! Governments fit the rank of the realm, revolts end, and republics, democracies and revolutions happen.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [7, 11, 42];
const REVOLT: u8 = 64;

const CHIEFDOM: u64 = 0;
const REPUBLIC: u64 = 2;
const EMPIRE: u64 = 3;
const DEMOCRACY: u64 = 4;

#[derive(Default)]
struct Summary {
    first_republic: Option<i32>,
    first_democracy: Option<i32>,
    revolutions: usize,
    politics_events: usize,
    governments: [usize; 7],
}

fn run(seed: u32) -> Summary {
    let mut sim = Sim::new(seed);
    let mut summary = Summary::default();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    // When each region started its current run of revolt.
    let mut burning: BTreeMap<usize, i32> = BTreeMap::new();
    let mut misfits = std::collections::BTreeSet::new();
    let mut revolting_years: BTreeMap<(i32, u64), ()> = BTreeMap::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        summary.politics_events += changes["events"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|event| event["type"] == 9)
            .count();
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        for civ in civs.values().filter(|civ| civ["endedYear"].is_null()) {
            let (stage, government) = (
                civ["stage"].as_u64().unwrap(),
                civ["government"].as_u64().unwrap(),
            );
            let at = format!("seed {seed}, year {year}, {}", civ["name"]);
            assert!(government <= 6, "{at}: government {government}");
            // Realms born from a split in the last step of the year are fitted next year.
            let misfit = (stage < 2) != (government == CHIEFDOM);
            let id = civ["id"].as_u64().unwrap();
            assert!(
                !misfit || misfits.insert(id),
                "{at}: stage {stage} with government {government}"
            );
            if !misfit {
                misfits.remove(&id);
            }
            assert!(
                government != EMPIRE || stage == 3,
                "{at}: empire at stage {stage}"
            );
            if government == REPUBLIC && summary.first_republic.is_none() {
                summary.first_republic = Some(year);
            }
            if government == DEMOCRACY && summary.first_democracy.is_none() {
                summary.first_democracy = Some(year);
            }
        }
        for region in 1..sim.owners().len() {
            let on = sim.land(region).2 & REVOLT != 0;
            match (on, burning.get(&region).copied()) {
                (true, None) => {
                    burning.insert(region, year);
                    revolting_years.insert((year, u64::from(sim.owners()[region])), ());
                }
                (true, Some(since)) => {
                    assert!(
                        year - since <= 10,
                        "seed {seed}: region {region} burns since {since}"
                    );
                }
                (false, _) => {
                    burning.remove(&region);
                }
            }
        }
    }
    for civ in civs.values().filter(|civ| civ["endedYear"].is_null()) {
        summary.governments[civ["government"].as_u64().unwrap() as usize] += 1;
    }
    summary.revolutions = revolting_years.len();
    summary
}

#[test]
fn politics_over_three_worlds() {
    let mut total = 0;
    for seed in SEEDS {
        let summary = run(seed);
        println!(
            "seed {seed}: republic {:?}, democracy {:?}, revolutions {}, events {}, now {:?}",
            summary.first_republic,
            summary.first_democracy,
            summary.revolutions,
            summary.politics_events,
            summary.governments
        );
        assert!(
            summary.first_republic.is_some_and(|year| year < 1500),
            "seed {seed}: no republic before 1500 CE"
        );
        assert!(
            summary.first_democracy.is_some_and(|year| year <= 2200),
            "seed {seed}: no democracy by 2200 CE"
        );
        total += summary.revolutions;
    }
    assert!(total >= 15, "only {total} revolutions");
}
