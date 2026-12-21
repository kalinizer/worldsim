//! Forced deportations: a conquering empire moves a captured people to its core.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [3, 42, 2024];
const YEARS: u32 = 5_500;
/// The reason the deportation events give, which marks them as this system's.
const WHY: &str = "to break a conquered people";

/// A civ as last reported: stage, government, and whether it has ended.
type State = (u64, u64, bool);

/// One run of a world: its deportation events in order, and when the first empire rose.
struct Run {
    /// Year, text and major flag.
    events: Vec<(i32, String, bool)>,
    first_empire: Option<i32>,
}

fn run(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut living: BTreeMap<u64, State> = BTreeMap::new();
    let mut run = Run {
        events: Vec::new(),
        first_empire: None,
    };
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            living.insert(
                civ["id"].as_u64().unwrap(),
                (
                    civ["stage"].as_u64().unwrap(),
                    civ["government"].as_u64().unwrap(),
                    !civ["endedYear"].is_null(),
                ),
            );
        }
        if run.first_empire.is_none()
            && living
                .values()
                .any(|&(stage, government, ended)| stage == 3 && government == 3 && !ended)
        {
            run.first_empire = Some(sim.year());
        }
        for event in changes["events"].as_array().unwrap() {
            if event["why"].as_str().unwrap_or("") != WHY {
                continue;
            }
            let civs = event["civs"].as_array().unwrap();
            assert!(
                !civs.is_empty(),
                "seed {seed}: a deportation names no realm"
            );
            let actor = civs[0].as_u64().unwrap();
            let &(stage, government, ended) = living
                .get(&actor)
                .unwrap_or_else(|| panic!("seed {seed}: unknown realm {actor}"));
            assert!(!ended, "seed {seed}: a dead realm deported people");
            assert_eq!(stage, 3, "seed {seed}: a realm below empire rank deported");
            assert_eq!(
                government, 3,
                "seed {seed}: a realm that is no empire deported"
            );
            run.events.push((
                sim.year(),
                event["text"].as_str().unwrap().to_owned(),
                event["major"].as_bool().unwrap(),
            ));
        }
    }
    run
}

#[test]
fn empires_deport_captured_peoples_and_tell_of_it() {
    let mut all: Vec<String> = Vec::new();
    for seed in SEEDS {
        let run = run(seed);
        let first = run
            .first_empire
            .unwrap_or_else(|| panic!("seed {seed}: no empire ever rose"));
        println!(
            "seed {seed}: {} deportations, first empire {first}",
            run.events.len()
        );
        assert!(!run.events.is_empty(), "seed {seed}: no deportations");
        assert!(
            run.events.len() <= 80,
            "seed {seed}: {} deportations is not rare",
            run.events.len()
        );
        for (year, text, _) in &run.events {
            assert!(*year >= first, "seed {seed}: {year}: {text}");
            assert!(text.chars().count() <= 120, "seed {seed}: {text}");
            assert!(text.ends_with('.'), "seed {seed}: {text}");
            assert_eq!(text.matches('*').count() % 2, 0, "seed {seed}: {text}");
            assert!(
                !text.contains("**") && !text.contains("  ") && !text.contains('\u{2014}'),
                "seed {seed}: {text}"
            );
        }
        all.extend(run.events.into_iter().map(|(_, text, _)| text));
    }
    // More than one way of saying it, so it does not read as a single stamp.
    let ways: BTreeSet<&str> = all
        .iter()
        .map(|text| {
            ["deported", "uprooted", "drove", "moved"]
                .into_iter()
                .find(|word| text.contains(word))
                .unwrap_or("other")
        })
        .collect();
    assert!(ways.len() >= 2, "only one wording used: {ways:?}");
}

#[test]
fn deportation_history_is_deterministic() {
    let (mut a, mut b) = (Sim::new(42), Sim::new(42));
    for _ in 0..2_000 {
        a.tick();
        b.tick();
    }
    assert_eq!(a.state_hash(), b.state_hash());
    assert_eq!(a.state_hash().len(), 16);
}
