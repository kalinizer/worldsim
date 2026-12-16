//! Great people, golden ages and dark ages.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::Sim;

const MINE: [u64; 5] = [1, 3, 4, 5, 7];

struct World {
    persons: BTreeMap<u64, Value>,
    texts: Vec<(u64, String, bool)>,
    golden: Vec<(u64, i64, i64)>,
    dead: BTreeSet<u64>,
    tribes: BTreeSet<u64>,
}

fn run(seed: u32) -> World {
    let mut sim = Sim::new(seed);
    let mut world = World {
        persons: BTreeMap::new(),
        texts: Vec::new(),
        golden: Vec::new(),
        dead: BTreeSet::new(),
        tribes: BTreeSet::new(),
    };
    let mut open: BTreeMap<u64, i64> = BTreeMap::new();
    for _ in 0..5_500 {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            world.texts.push((
                event["type"].as_u64().unwrap(),
                event["text"].as_str().unwrap().to_owned(),
                event["major"] == true,
            ));
        }
        for person in changes["persons"].as_array().unwrap() {
            world
                .persons
                .insert(person["id"].as_u64().unwrap(), person.clone());
        }
        for civ in changes["civs"].as_array().unwrap() {
            let id = civ["id"].as_u64().unwrap();
            if civ["stage"] == 0 {
                world.tribes.insert(id);
            }
            if !civ["endedYear"].is_null() {
                world.dead.insert(id);
            }
            match (civ["golden"] == true, open.get(&id).copied()) {
                (true, None) => {
                    assert!(civ["stage"] != 0, "a tribe had a golden age");
                    assert!(civ["endedYear"].is_null(), "a dead civ had a golden age");
                    open.insert(id, year);
                }
                (false, Some(start)) => {
                    world.golden.push((id, start, year));
                    open.remove(&id);
                }
                _ => {}
            }
        }
    }
    world
}

fn mine(world: &World) -> Vec<&Value> {
    world
        .persons
        .values()
        .filter(|p| MINE.contains(&p["kind"].as_u64().unwrap()))
        .filter(|p| p["note"].as_str().unwrap().starts_with("who"))
        .collect()
}

#[test]
fn notes_are_short_and_start_with_who() {
    for seed in [42, 7, 9_127] {
        let world = run(seed);
        let people = mine(&world);
        println!("seed {seed}: {} great people", people.len());
        assert!((60..=160).contains(&people.len()), "seed {seed}");
        for person in people {
            let note = person["note"].as_str().unwrap();
            assert!(!note.contains('*') && note.chars().count() < 90, "{note}");
        }
    }
}

#[test]
fn every_kind_appears() {
    for seed in [42, 7, 9_127] {
        let world = run(seed);
        let kinds: BTreeSet<u64> = mine(&world)
            .iter()
            .map(|p| p["kind"].as_u64().unwrap())
            .collect();
        assert_eq!(kinds.len(), MINE.len(), "seed {seed}: {kinds:?}");
    }
}

#[test]
fn golden_ages_are_bounded() {
    for seed in [42, 7, 9_127] {
        let world = run(seed);
        println!("seed {seed}: {} golden ages", world.golden.len());
        assert!(!world.golden.is_empty(), "seed {seed}");
        let mut last: BTreeMap<u64, i64> = BTreeMap::new();
        for &(civ, start, end) in &world.golden {
            assert!(end - start <= 131, "seed {seed}: {} years", end - start);
            if let Some(&before) = last.get(&civ) {
                assert!(start - before >= 250, "seed {seed}: two ages too close");
            }
            last.insert(civ, start);
        }
    }
}

#[test]
fn stories_are_not_repeated_and_few_are_major() {
    for seed in [42, 7, 9_127] {
        let world = run(seed);
        let names: Vec<String> = mine(&world)
            .iter()
            .map(|p| {
                let house = p["house"].as_str().unwrap();
                format!("*{} {house}*", p["name"].as_str().unwrap())
            })
            .collect();
        let ours: Vec<&(u64, String, bool)> = world
            .texts
            .iter()
            .filter(|(kind, text, _)| {
                (*kind == 7 && text.contains("golden age"))
                    || names.iter().any(|name| text.contains(name.as_str()))
            })
            .collect();
        let unique: BTreeSet<&String> = ours.iter().map(|t| &t.1).collect();
        println!("seed {seed}: {} of our events", ours.len());
        assert_eq!(unique.len(), ours.len(), "seed {seed}: a text came twice");
        let major = ours.iter().filter(|t| t.2).count();
        assert!(major * 4 <= ours.len(), "seed {seed}: {major} major");
    }
}
