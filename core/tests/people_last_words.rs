//! Notable people get a line of last words in the chronicle after they die.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [7, 11, 42];
const YEARS: u32 = 3_000;

fn full_name(person: &Value) -> String {
    let name = person["name"].as_str().unwrap();
    let house = person["house"].as_str().unwrap();
    if house.is_empty() {
        name.to_owned()
    } else {
        format!("{name} {house}")
    }
}

fn check_last_words(text: &str, at: &str) {
    assert!(text.chars().count() <= 120, "{at}: {text}");
    assert!(text.ends_with('.'), "{at}: {text}");
    let stars = text.matches('*').count();
    assert!(stars > 0 && stars.is_multiple_of(2), "{at}: {text}");
    assert!(!text.contains("**"), "{at}: {text}");
    assert!(!text.contains("  "), "{at}: {text}");
    assert!(!text.contains('\u{2014}'), "{at}: {text}");
}

#[test]
fn last_words_appear_when_notable_persons_die() {
    let mut total = 0;
    for seed in SEEDS {
        let mut sim = Sim::new(seed);
        let mut persons: BTreeMap<u64, Value> = BTreeMap::new();
        let mut seen = 0;
        for _ in 0..YEARS {
            sim.tick();
            let year = sim.year();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for person in changes["persons"].as_array().unwrap() {
                persons.insert(person["id"].as_u64().unwrap(), person.clone());
            }
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if !text.contains("last words") {
                    continue;
                }
                seen += 1;
                let at = format!("seed {seed}, year {year}: {text}");
                check_last_words(text, &at);
                assert_eq!(event["year"].as_i64(), Some(i64::from(year)), "{at}");
                assert!(!event["civs"].as_array().unwrap().is_empty(), "{at}");
                let died = persons.values().any(|person| {
                    person["diedYear"].as_i64() == Some(i64::from(year) - 1)
                        && !person["note"].as_str().unwrap_or("").is_empty()
                        && text.contains(&format!("*{}*", full_name(person)))
                });
                assert!(died, "{at}: no notable person died the year before");
            }
        }
        println!("seed {seed}: {seen} last words");
        assert!(seen > 0, "seed {seed}: no last words in {YEARS} years");
        total += seen;
    }
    assert!(total >= 3, "only {total} last words");
}

#[test]
fn last_words_are_deterministic() {
    let mut first = Sim::new(42);
    let mut second = Sim::new(42);
    let mut quotes = 0;
    for _ in 0..YEARS {
        first.tick();
        second.tick();
        let a: Value = serde_json::from_str(&first.take_changes_json()).unwrap();
        let b: Value = serde_json::from_str(&second.take_changes_json()).unwrap();
        let a_events = a["events"].as_array().unwrap();
        let b_events = b["events"].as_array().unwrap();
        assert_eq!(a_events, b_events);
        quotes += a_events
            .iter()
            .filter(|event| event["text"].as_str().unwrap().contains("last words"))
            .count();
    }
    assert_eq!(first.state_hash(), second.state_hash());
    assert!(quotes > 0, "no last words to compare");
}
