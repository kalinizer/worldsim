//! Rules that must hold in every year of every world.

use std::{
    collections::{BTreeMap, BTreeSet},
    env, fs,
    path::Path,
};

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;

/// What the page would know after reading every change so far.
#[derive(Default)]
struct Page {
    civs: BTreeMap<u64, Value>,
    settlements: BTreeMap<u64, Value>,
}

fn id(record: &Value) -> u64 {
    record["id"].as_u64().unwrap()
}

fn living(records: &BTreeMap<u64, Value>) -> impl Iterator<Item = &Value> {
    records
        .values()
        .filter(|record| record["endedYear"].is_null())
}

fn check_world(seed: u32) {
    let mut sim = Sim::new(seed);
    let mut page = Page::default();
    let mut last_event = 0;
    for step in 0..=YEARS {
        if step > 0 {
            sim.tick();
        }
        let year = i64::from(sim.year());
        let at = format!("seed {seed}, year {year}");
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();

        let mut named = BTreeSet::new();
        for event in changes["events"].as_array().unwrap() {
            last_event += 1;
            assert_eq!(id(event), last_event, "{at}: event ids have a gap");
            assert_eq!(event["year"], year, "{at}");
            let text = event["text"].as_str().unwrap();
            assert!(text.chars().count() <= 120, "{at}: {text}");
            assert!(text.ends_with('.'), "{at}: {text}");
            assert_eq!(text.matches('*').count() % 2, 0, "{at}: {text}");
            assert!(!text.contains("**") && !text.contains("  "), "{at}: {text}");
            let civs = event["civs"].as_array().unwrap();
            assert!((1..=4).contains(&civs.len()), "{at}: {text}");
            named.extend(civs.iter().map(|civ| civ.as_u64().unwrap()));
        }

        for civ in changes["civs"].as_array().unwrap() {
            let old = page.civs.insert(id(civ), civ.clone());
            let old_color = old.as_ref().map_or(0, |old| old["color"].as_u64().unwrap());
            assert!(
                old.is_none_or(|old| old["endedYear"].is_null()),
                "{at}: a dead civ came back"
            );
            if !civ["endedYear"].is_null() {
                assert!(
                    named.contains(&id(civ)),
                    "{at}: {} ended without a word",
                    civ["name"]
                );
            }
            if old_color != 0 {
                assert_eq!(
                    civ["color"], old_color,
                    "{at}: {} changed color",
                    civ["name"]
                );
            }
        }
        for settlement in changes["settlements"].as_array().unwrap() {
            page.settlements.insert(id(settlement), settlement.clone());
        }

        let realms: Vec<&Value> = living(&page.civs).filter(|civ| civ["stage"] != 0).collect();
        assert!(realms.len() <= 24, "{at}: {} realms", realms.len());
        let colors: BTreeSet<u64> = realms
            .iter()
            .map(|civ| civ["color"].as_u64().unwrap())
            .collect();
        assert!(!colors.contains(&0), "{at}: a realm has no color");
        for civ in living(&page.civs) {
            let capital = &page.settlements[&civ["capital"].as_u64().unwrap()];
            assert!(
                capital["endedYear"].is_null(),
                "{at}: {} has a dead capital",
                civ["name"]
            );
            assert_eq!(
                capital["civ"], civ["id"],
                "{at}: {} lost its capital",
                civ["name"]
            );
        }
        for settlement in living(&page.settlements) {
            let owner = &page.civs[&settlement["civ"].as_u64().unwrap()];
            assert!(
                owner["endedYear"].is_null(),
                "{at}: {} has a dead owner",
                settlement["name"]
            );
            let region = settlement["region"].as_u64().unwrap() as usize;
            let land = u64::from(sim.owners()[region]);
            assert!(
                land == 0 || land == id(owner),
                "{at}: {} is on foreign land",
                settlement["name"]
            );
        }
        for (region, &owner) in sim.owners().iter().enumerate() {
            if owner != 0 {
                let civ = &page.civs[&u64::from(owner)];
                assert!(
                    civ["endedYear"].is_null(),
                    "{at}: region {region} belongs to the dead"
                );
                assert_ne!(civ["stage"], 0, "{at}: a tribe owns region {region}");
            }
        }

        let total: u64 = sim
            .populations()
            .iter()
            .map(|&people| u64::from(people))
            .sum();
        assert!(
            (20_000..1_500_000_000).contains(&total),
            "{at}: {total} people"
        );
        if step % 500 == 0 {
            for civ in living(&page.civs) {
                check_detail(&sim, civ, &at, last_event);
            }
        }
    }
    assert!(
        page.civs.len() > 100,
        "seed {seed}: only {} civs ever",
        page.civs.len()
    );
}

fn check_detail(sim: &Sim, civ: &Value, at: &str, last_event: u64) {
    let detail: Value = serde_json::from_str(&sim.civ_detail_json(id(civ) as u16)).unwrap();
    assert_eq!(detail["id"], civ["id"], "{at}");
    assert!(
        detail["populationHistory"].as_array().unwrap().len() <= 61,
        "{at}"
    );
    let key = detail["keyEvents"].as_array().unwrap();
    assert!(key.len() <= 6, "{at}");
    assert!(key.is_sorted_by_key(|event| event.as_u64()), "{at}");
    assert!(
        key.iter()
            .all(|event| event.as_u64().unwrap() <= last_event),
        "{at}"
    );
    for relation in detail["relations"].as_array().unwrap() {
        assert_ne!(relation["civ"], civ["id"], "{at}");
        assert_ne!(relation["note"], "", "{at}");
    }
}

#[test]
fn rules_hold_in_world_42() {
    check_world(42);
}

#[test]
fn rules_hold_in_other_worlds() {
    for seed in [7, 9_127, u32::MAX] {
        check_world(seed);
    }
}

#[test]
fn rich_land_is_more_crowded_than_poor_land() {
    for seed in 1..=5 {
        let mut sim = Sim::new(seed);
        for _ in 0..1_500 {
            sim.tick();
        }
        let crowding = |low: f64, high: f64| {
            let (mut people, mut area) = (0.0, 0.0);
            for region in 1..sim.owners().len() {
                if (low..high).contains(&sim.fertility(region)) {
                    people += f64::from(sim.populations()[region]);
                    area += f64::from(sim.area(region));
                }
            }
            people / area
        };
        assert!(
            crowding(15.0, 1e9) > 4.0 * crowding(0.0, 3.0),
            "seed {seed}"
        );
    }
}

#[test]
fn unknown_civs_have_no_details() {
    let sim = Sim::new(42);
    assert_eq!(sim.civ_detail_json(0), "null");
    assert_eq!(sim.civ_detail_json(60_000), "null");
}

/// The golden run ends before the first realm, so this one covers the later ages.
#[test]
fn golden_long_run_matches() {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden/seed42-5500y.hash");
    let mut sim = Sim::new(42);
    for _ in 0..YEARS {
        sim.tick();
    }
    let actual = sim.state_hash() + "\n";
    if env::var_os("UPDATE_GOLDEN").is_some() {
        fs::write(&path, actual).unwrap();
    } else {
        let expected = fs::read_to_string(&path).expect("no saved hash yet: run with --update");
        assert_eq!(expected, actual, "the 5,500-year history changed");
    }
}
