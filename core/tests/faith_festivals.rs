//! Feasts in the calendars of faiths: they are told now and then, never every year.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::{Sim, contract::event::RELIGION};

const SEEDS: [u32; 3] = [42, 7, 99];
const YEARS: u32 = 5_500;
/// Years before the same faith's feast may be told again, as in faith.rs.
const FEAST_QUIET: i64 = 120;
const WHY: &str = "a feast day in the calendar of its faith";

/// The starred names in an event text.
fn starred(text: &str) -> Vec<&str> {
    text.split('*').skip(1).step_by(2).collect()
}

fn check_text(seed: u32, text: &str) {
    let at = format!("seed {seed}: {text}");
    assert!(text.chars().count() <= 120, "{at}");
    assert!(text.ends_with('.'), "{at}");
    assert!(!text.contains("**") && !text.contains("  "), "{at}");
    assert!(!text.contains('\u{2014}'), "{at}");
    assert!(text.matches('*').count().is_multiple_of(2), "{at}");
}

#[derive(Default)]
struct Run {
    /// Year, faith name and text of every feast told.
    feasts: Vec<(i64, String, String)>,
    faiths: BTreeSet<String>,
    hash: String,
}

fn run(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut civs: BTreeMap<u64, String> = BTreeMap::new();
    let mut run = Run::default();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(
                civ["id"].as_u64().unwrap(),
                civ["name"].as_str().unwrap().to_owned(),
            );
        }
        for faith in changes["faiths"].as_array().unwrap() {
            run.faiths
                .insert(faith["name"].as_str().unwrap().to_owned());
        }
        for event in changes["events"].as_array().unwrap() {
            if event["why"].as_str() != Some(WHY) {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            check_text(seed, text);
            assert_eq!(event["type"].as_u64(), Some(u64::from(RELIGION)), "{text}");
            assert_eq!(event["major"].as_bool(), Some(false), "{text}");
            let named: Vec<u64> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|civ| civ.as_u64().unwrap())
                .collect();
            assert_eq!(named.len(), 1, "{text}");
            let civ = civs
                .get(&named[0])
                .unwrap_or_else(|| panic!("seed {seed}: unknown civ in {text}"));
            let faith = starred(text)
                .into_iter()
                .find(|name| *name != civ)
                .unwrap_or_else(|| panic!("seed {seed}: no faith named in {text}"));
            run.feasts.push((year, faith.to_owned(), text.to_owned()));
        }
    }
    run.hash = sim.state_hash();
    run
}

#[test]
fn faiths_tell_of_their_feasts_now_and_then() {
    let mut total = 0;
    for seed in SEEDS {
        let run = run(seed);
        println!(
            "seed {seed}: {} feasts told over {} faiths",
            run.feasts.len(),
            run.faiths.len()
        );
        assert!(
            !run.feasts.is_empty(),
            "seed {seed}: no feast was ever told"
        );
        assert!(
            run.feasts.len() < 500,
            "seed {seed}: {} feasts is too many",
            run.feasts.len()
        );
        // A faith never tells of a feast two years running.
        let mut last: BTreeMap<&str, i64> = BTreeMap::new();
        for (year, faith, text) in &run.feasts {
            if let Some(before) = last.insert(faith, *year) {
                assert!(
                    year - before >= FEAST_QUIET,
                    "seed {seed}: {text} came {} years after the last",
                    year - before
                );
            }
        }
        let told: BTreeSet<&str> = run
            .feasts
            .iter()
            .map(|(_, faith, _)| faith.as_str())
            .collect();
        assert!(told.len() >= 2, "seed {seed}: feasts of only one faith");
        // Most years pass without a feast being told.
        let feast_years: BTreeSet<i64> = run.feasts.iter().map(|(year, _, _)| *year).collect();
        assert!(
            feast_years.len() * 2 < YEARS as usize,
            "seed {seed}: feasts in {} of {YEARS} years",
            feast_years.len()
        );
        total += run.feasts.len();
    }
    assert!(total > 0);
}

#[test]
fn feast_history_is_deterministic() {
    let (mut a, mut b) = (Sim::new(42), Sim::new(42));
    for _ in 0..1_500 {
        a.tick();
        b.tick();
        assert_eq!(a.state_hash(), b.state_hash());
        assert_eq!(a.take_changes_json(), b.take_changes_json());
    }
    assert_eq!(a.state_hash().len(), 16);
}
