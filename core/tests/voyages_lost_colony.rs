//! Colonies cut off by war or disaster and found again centuries later.

use serde_json::Value;
use world_sim_core::Sim;

const POLITICS: u64 = 9;
const EXPLORATION: u64 = 10;
const LOST_YEARS: i64 = 200;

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

#[test]
fn lost_colonies_are_found_again_centuries_later() {
    let mut total_lost = 0;
    let mut total_found = 0;
    for seed in [42, 7, 9_127] {
        let mut sim = Sim::new(seed);
        let mut lost_years: Vec<i64> = Vec::new();
        let mut found_years: Vec<i64> = Vec::new();
        for _ in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                let kind = event["type"].as_u64().unwrap();
                let year = event["year"].as_i64().unwrap();
                let text = event["text"].as_str().unwrap();
                let civs = event["civs"].as_array().unwrap();
                if kind == POLITICS && text.contains("cut off") && text.contains("colony") {
                    check_text(text);
                    assert!(!civs.is_empty(), "seed {seed}, year {year}: no civ");
                    lost_years.push(year);
                    total_lost += 1;
                }
                if kind == EXPLORATION && text.contains("lost colony") {
                    check_text(text);
                    assert!(!civs.is_empty(), "seed {seed}, year {year}: no civ");
                    assert!(
                        lost_years.iter().any(|&loss| year - loss >= LOST_YEARS),
                        "seed {seed}, year {year}: found too soon: {text}"
                    );
                    found_years.push(year);
                    total_found += 1;
                }
            }
        }
        println!(
            "seed {seed}: {} colonies cut off, {} found again; lost {lost_years:?}, found {found_years:?}",
            lost_years.len(),
            found_years.len()
        );
    }
    assert!(total_lost > 0, "no colony was cut off");
    assert!(total_found > 0, "no lost colony was found again");
}
