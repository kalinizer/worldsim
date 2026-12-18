//! Rulers and houses: every realm has a living ruler, families stay small.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [1, 7, 42];

fn id(record: &Value) -> u64 {
    record["id"].as_u64().unwrap()
}

#[derive(Default)]
struct Report {
    persons: usize,
    longest_house: i64,
    events: usize,
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut persons: BTreeMap<u64, Value> = BTreeMap::new();
    // Per realm: the house now ruling, and the first and last year it was seen.
    let mut reigns: BTreeMap<u64, (String, i64, i64)> = BTreeMap::new();
    let mut report = Report::default();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(id(civ), civ.clone());
        }
        for person in changes["persons"].as_array().unwrap() {
            persons.insert(id(person), person.clone());
        }
        report.events += changes["events"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|e| e["type"] == 9)
            .count();
        for person in persons.values() {
            let parent = person["parent"].as_u64().unwrap();
            if parent != 0 {
                let born = person["bornYear"].as_i64().unwrap();
                assert!(
                    persons[&parent]["bornYear"].as_i64().unwrap() < born,
                    "seed {seed}: {person} has parent {}",
                    persons[&parent]
                );
            }
        }
        for civ in civs.values() {
            if !civ["endedYear"].is_null() || civ["stage"] == 0 {
                continue;
            }
            // Realms born this very year get their ruler in the next one.
            if civ["foundedYear"].as_i64().unwrap() >= year {
                continue;
            }
            let ruler = &persons[&civ["ruler"].as_u64().unwrap()];
            let at = format!("seed {seed}, year {year}, {}", civ["name"]);
            assert!(ruler["diedYear"].is_null(), "{at}: dead ruler");
            assert_eq!(ruler["civ"], civ["id"], "{at}: ruler of another realm");
            let house = ruler["house"].as_str().unwrap().to_owned();
            let entry = reigns.entry(id(civ)).or_insert((house.clone(), year, year));
            if entry.0 != house {
                report.longest_house = report.longest_house.max(entry.2 - entry.1);
                *entry = (house, year, year);
            }
            entry.2 = year;
        }
    }
    report.persons = persons.len() - 1;
    for (_, first, last) in reigns.values() {
        report.longest_house = report.longest_house.max(last - first);
    }
    report
}

#[test]
fn realms_have_rulers_and_families_stay_small() {
    let mut longest = 0;
    for seed in SEEDS {
        let report = run(seed);
        println!(
            "seed {seed}: {} persons, {} politics events, longest house {}",
            report.persons, report.events, report.longest_house
        );
        assert!(
            report.persons <= 8_000,
            "seed {seed}: {} persons",
            report.persons
        );
        assert!(report.events >= 1, "seed {seed}: no politics events");
        longest = longest.max(report.longest_house);
    }
    assert!(longest >= 150, "longest house ruled {longest} years");
}
