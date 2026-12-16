//! Ruins, digs, myths and one-sided histories.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [3, 42, 77];
const CULTURE: u64 = 7;
const RUIN: u64 = 0;
const DIG: u64 = 8;
const INDUSTRIAL: u64 = 4;
const MYTH_WORDS: [&str; 7] = ["say", "tell", "told", "sung", "swear", "teach", "remember"];

#[derive(Default)]
struct World {
    events: BTreeMap<u64, Value>,
    myths: Vec<String>,
    culture_events: usize,
    total_events: usize,
    first_industrial: Option<i64>,
    digs: Vec<i64>,
    most_ruins: usize,
    telling_checks: usize,
}

fn run(seed: u32) -> World {
    let mut sim = Sim::new(seed);
    let mut world = World::default();
    let mut settlements: BTreeMap<u64, Value> = BTreeMap::new();
    let mut sites: BTreeMap<u64, Value> = BTreeMap::new();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            world.total_events += 1;
            let id = event["id"].as_u64().unwrap();
            let text = event["text"].as_str().unwrap();
            if event["type"] == CULTURE {
                world.culture_events += 1;
                let is_myth =
                    MYTH_WORDS.iter().any(|w| text.contains(w)) && !text.starts_with("Diggers");
                if is_myth {
                    world.myths.push(text.to_owned());
                }
            }
            world.events.insert(id, event.clone());
        }
        for (list, key) in [
            (&mut civs, "civs"),
            (&mut settlements, "settlements"),
            (&mut sites, "sites"),
        ] {
            for record in changes[key].as_array().unwrap() {
                list.insert(record["id"].as_u64().unwrap(), record.clone());
            }
        }
        if world.first_industrial.is_none()
            && civs
                .values()
                .any(|c| c["age"].as_u64().unwrap() >= INDUSTRIAL && c["endedYear"].is_null())
        {
            world.first_industrial = Some(year);
        }
        let standing: Vec<&Value> = sites
            .values()
            .filter(|s| s["kind"] == RUIN && s["endedYear"].is_null())
            .collect();
        world.most_ruins = world.most_ruins.max(standing.len());
        let living: BTreeSet<u64> = settlements
            .values()
            .filter(|s| s["endedYear"].is_null())
            .map(|s| s["region"].as_u64().unwrap())
            .collect();
        for ruin in standing {
            let region = ruin["region"].as_u64().unwrap();
            assert!(
                !living.contains(&region),
                "seed {seed}, year {year}: ruin under a town"
            );
        }
        for site in changes["sites"].as_array().unwrap() {
            if site["kind"] == DIG && site["builtYear"] == year {
                world.digs.push(year);
            }
        }
        if year % 250 == 0 {
            for &id in civs.keys() {
                check_tellings(&sim, id, &world.events, &mut world.telling_checks);
            }
        }
    }
    for &id in civs.keys() {
        check_tellings(&sim, id, &world.events, &mut world.telling_checks);
    }
    world
}

fn check_tellings(sim: &Sim, civ: u64, events: &BTreeMap<u64, Value>, checks: &mut usize) {
    let detail: Value = serde_json::from_str(&sim.civ_detail_json(civ as u16)).unwrap();
    let tellings = detail["tellings"].as_array().unwrap();
    assert!(tellings.len() <= 4);
    for telling in tellings {
        let event = &events[&telling["event"].as_u64().unwrap()];
        let involved: Vec<u64> = event["civs"]
            .as_array()
            .unwrap()
            .iter()
            .map(|c| c.as_u64().unwrap())
            .collect();
        // The page only gets the first four civs of an event.
        assert!(
            involved.len() == 4 || involved.contains(&civ),
            "civ {civ} tells {}",
            event["text"]
        );
        assert!(!telling["text"].as_str().unwrap().is_empty());
        *checks += 1;
    }
}

fn wording(text: &str) -> String {
    let mut out = String::new();
    let mut named = false;
    for c in text.chars() {
        match c {
            '*' => {
                named = !named;
                if named {
                    out.push('*');
                }
            }
            c if named || c.is_ascii_digit() || c == ',' => {}
            c => out.push(c),
        }
    }
    out
}

#[test]
fn the_world_remembers() {
    let (mut myths, mut wordings, mut totals) = (Vec::new(), BTreeSet::new(), Vec::new());
    for seed in SEEDS {
        let world = run(seed);
        assert!(
            world.most_ruins < 70,
            "seed {seed}: {} ruins",
            world.most_ruins
        );
        assert!(
            world.telling_checks > 0,
            "seed {seed}: nobody tells anything"
        );
        if let Some(first) = world.first_industrial {
            assert!(
                world.digs.iter().all(|&y| y >= first),
                "seed {seed}: early dig"
            );
        } else {
            assert!(world.digs.is_empty());
        }
        assert!(world.digs.len() <= 12);
        for text in &world.myths {
            wordings.insert(wording(text));
        }
        myths.push(world.myths.len());
        totals.push(world.total_events);
        println!(
            "seed {seed}: {} myths, {} culture events, {} digs, {} ruins at most, {} tellings",
            world.myths.len(),
            world.culture_events,
            world.digs.len(),
            world.most_ruins,
            world.telling_checks
        );
    }
    assert!(myths.iter().sum::<usize>() >= 10, "{myths:?}");
    assert!(wordings.len() >= 8, "{} wordings", wordings.len());
}
