//! A land whose people are gone and forgotten, found again by a later realm.

use serde_json::Value;
use world_sim_core::Sim;

const EXPLORATION: u64 = 10;
const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [42, 7, 9_127];
/// A forgotten land lies empty this long before it can be found.
const FORGOTTEN_YEARS: i64 = 100;

struct Find {
    year: i64,
    text: String,
}

fn check_text(text: &str) {
    assert!(text.chars().count() <= 120, "too long: {text}");
    assert!(text.ends_with('.'), "no full stop: {text}");
    assert!(
        !text.contains("**") && !text.contains("  "),
        "bad spacing: {text}"
    );
    assert!(!text.contains('—'), "em dash: {text}");
    let stars = text.matches('*').count();
    assert!(
        stars >= 2 && stars.is_multiple_of(2),
        "names not wrapped: {text}"
    );
}

/// Reads the years out of "empty for 1,234 years". Every wording counts them.
fn years_in(text: &str) -> i64 {
    let at = text.find(" years").expect("no years in the text");
    let digits: String = text[..at]
        .chars()
        .rev()
        .take_while(char::is_ascii_digit)
        .collect();
    let number: String = digits.chars().rev().collect();
    number.parse().expect("year count")
}

fn run(seed: u32) -> Vec<Find> {
    let mut sim = Sim::new(seed);
    let mut finds = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["type"].as_u64() != Some(EXPLORATION) {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            if !text.contains("forgotten") && !text.contains("forgetting") {
                continue;
            }
            let region = event["region"].as_u64().unwrap() as usize;
            let civs: Vec<u64> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|c| c.as_u64().unwrap())
                .collect();
            assert!(!civs.is_empty(), "seed {seed}, year {year}: no civ");
            // The finder holds the old heart by the end of the year. A war may still
            // pass it on within the same year, so only an empty land would be wrong.
            assert_ne!(
                sim.owners()[region],
                0,
                "seed {seed}, year {year}: the found land is unclaimed: {text}"
            );
            finds.push(Find {
                year: i64::from(year),
                text: text.to_owned(),
            });
        }
    }
    finds
}

#[test]
fn forgotten_lands_are_found_again() {
    let mut total = 0;
    for seed in SEEDS {
        let finds = run(seed);
        for find in &finds {
            check_text(&find.text);
            let years = years_in(&find.text);
            assert!(
                years >= FORGOTTEN_YEARS,
                "seed {seed}, year {}: found after only {years} years: {}",
                find.year,
                find.text
            );
        }
        total += finds.len();
    }
    assert!(total >= 3, "only {total} forgotten lands found");
}

#[test]
fn rediscovery_is_deterministic() {
    let a = run(42);
    let b = run(42);
    let texts_a: Vec<&str> = a.iter().map(|f| f.text.as_str()).collect();
    let texts_b: Vec<&str> = b.iter().map(|f| f.text.as_str()).collect();
    assert_eq!(texts_a, texts_b);
    assert!(!a.is_empty(), "no rediscovery in seed 42");
}
