//! Container shipping: modern sea lanes carry more traffic and say so once.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [3, 42, 77];
const SEA: u64 = 1;
const ECONOMY: u64 = 8;
const MODERN: u64 = 5;

fn take_changes(sim: &mut Sim) -> Value {
    serde_json::from_str(&sim.take_changes_json()).unwrap()
}

#[test]
fn container_shipping_starts_with_the_modern_age() {
    for seed in SEEDS {
        let mut sim = Sim::new(seed);
        let mut modern_since: BTreeMap<u64, i64> = BTreeMap::new();
        let mut settlement_civ: BTreeMap<u64, u64> = BTreeMap::new();
        let mut routes: BTreeMap<u64, Value> = BTreeMap::new();
        let (mut events, mut modern_routes, mut first_modern) = (0, 0, None);

        let initial = take_changes(&mut sim);
        for civ in initial["civs"].as_array().unwrap() {
            if civ["age"].as_u64().unwrap() >= MODERN {
                let when = i64::from(sim.year());
                modern_since.insert(civ["id"].as_u64().unwrap(), when);
                first_modern = Some(when);
            }
        }
        for settlement in initial["settlements"].as_array().unwrap() {
            settlement_civ.insert(
                settlement["id"].as_u64().unwrap(),
                settlement["civ"].as_u64().unwrap(),
            );
        }

        for _ in 0..5_500 {
            sim.tick();
            let year = i64::from(sim.year());
            let changes = take_changes(&mut sim);
            for civ in changes["civs"].as_array().unwrap() {
                let id = civ["id"].as_u64().unwrap();
                if civ["age"].as_u64().unwrap() >= MODERN {
                    modern_since.entry(id).or_insert(year);
                    first_modern.get_or_insert(year);
                }
            }
            for settlement in changes["settlements"].as_array().unwrap() {
                settlement_civ.insert(
                    settlement["id"].as_u64().unwrap(),
                    settlement["civ"].as_u64().unwrap(),
                );
            }
            for route in changes["routes"].as_array().unwrap() {
                if route["kind"].as_u64() != Some(SEA) {
                    continue;
                }
                let opened = route["openedYear"].as_i64().unwrap();
                let from = settlement_civ[&route["from"].as_u64().unwrap()];
                let to = settlement_civ[&route["to"].as_u64().unwrap()];
                let both_modern = modern_since.get(&from).is_some_and(|&when| when <= opened)
                    && modern_since.get(&to).is_some_and(|&when| when <= opened);
                if both_modern {
                    let traffic = route["traffic"].as_u64().unwrap();
                    assert!(
                        (2..=5).contains(&traffic),
                        "seed {seed}, year {year}: modern sea route traffic {traffic}"
                    );
                    modern_routes += 1;
                }
                routes.insert(route["id"].as_u64().unwrap(), route.clone());
            }
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if !text.to_ascii_lowercase().contains("container") {
                    continue;
                }
                events += 1;
                assert_eq!(event["type"].as_u64(), Some(ECONOMY), "seed {seed}: {text}");
                assert_eq!(event["major"].as_bool(), Some(false), "seed {seed}: {text}");
                assert!(text.chars().count() <= 120, "seed {seed}: {text}");
                assert!(text.ends_with('.'), "seed {seed}: {text}");
                assert!(
                    !text.contains("**") && !text.contains("  "),
                    "seed {seed}: {text}"
                );
                assert!(!text.contains('\u{2014}'), "seed {seed}: {text}");
                let stars = text.matches('*').count();
                assert!(stars > 0 && stars % 2 == 0, "seed {seed}: {text}");
                let civs = event["civs"].as_array().unwrap();
                assert!(!civs.is_empty(), "seed {seed}: {text}");
                let first = first_modern.expect("modern age seen before containers");
                assert!(
                    year >= first,
                    "seed {seed}, year {year}: containers before modern age {first}"
                );
                for civ in civs {
                    let id = civ.as_u64().unwrap();
                    assert!(
                        modern_since.get(&id).is_some_and(|&when| when <= year),
                        "seed {seed}, year {year}: civ {id} not modern in {text}"
                    );
                }
            }
        }

        assert!(
            (1..=8).contains(&events),
            "seed {seed}: {events} container events"
        );
        let year = i64::from(sim.year());
        for route in routes.values() {
            if route["kind"].as_u64() != Some(SEA) || !route["closedYear"].is_null() {
                continue;
            }
            let from = settlement_civ[&route["from"].as_u64().unwrap()];
            let to = settlement_civ[&route["to"].as_u64().unwrap()];
            let long_modern = modern_since
                .get(&from)
                .is_some_and(|&when| when <= year - 25)
                && modern_since.get(&to).is_some_and(|&when| when <= year - 25);
            if long_modern {
                let traffic = route["traffic"].as_u64().unwrap();
                assert!(
                    traffic >= 2,
                    "seed {seed}, year {year}: old modern sea route traffic {traffic}"
                );
            }
        }
        eprintln!("seed {seed}: {events} container events, {modern_routes} modern sea records");
    }
}
