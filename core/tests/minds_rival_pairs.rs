//! Rival pairs: a lasting feud between two realms flares up again and again.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::{Sim, contract::event::DIPLOMACY};

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [42, 7, 2024];

/// The `why` line marks each kind of feud event.
const BORN: &str = "a grudge that will not die";
const FLARED: &str = "an old feud flaring up";
const ENDED: &str = "the old grudge burned out";

#[derive(Default)]
struct Run {
    feuds: Vec<Feud>,
    /// Year and civs of each war event.
    wars: Vec<(i32, Vec<u16>)>,
}

struct Feud {
    year: i32,
    pair: (u16, u16),
    kind: &'static str,
    text: String,
}

fn run(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut run = Run::default();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let year = event["year"].as_i64().unwrap() as i32;
            let civs: Vec<u16> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|civ| civ.as_u64().unwrap() as u16)
                .collect();
            if event["type"] == 0 {
                run.wars.push((year, civs.clone()));
            }
            if event["type"] != DIPLOMACY {
                continue;
            }
            let why = event["why"].as_str().unwrap_or("");
            let kind = if why == BORN {
                "born"
            } else if why == FLARED {
                "flared"
            } else if why == ENDED {
                "ended"
            } else {
                continue;
            };
            run.feuds.push(Feud {
                year,
                pair: (civs[0], civs[1]),
                kind,
                text: event["text"].as_str().unwrap().to_owned(),
            });
        }
    }
    run
}

fn check_text(text: &str) {
    assert!(text.chars().count() <= 120, "too long: {text}");
    assert!(text.ends_with('.'), "no period: {text}");
    assert!(!text.contains("**"), "bold markup: {text}");
    assert!(!text.contains("  "), "double space: {text}");
    assert!(!text.contains('—') && !text.contains('–'), "dash: {text}");
    let stars = text.matches('*').count();
    assert!(
        stars >= 2 && stars.is_multiple_of(2),
        "names not marked: {text}"
    );
}

#[test]
fn rival_pairs_are_born_flare_and_end_and_read_well() {
    let (mut born, mut flared, mut ended) = (0, 0, 0);
    let mut flares_by_pair: BTreeMap<(u16, u16), usize> = BTreeMap::new();
    let mut wars_after_feud = 0;
    for seed in SEEDS {
        let run = run(seed);
        let mut first_feud: BTreeMap<(u16, u16), i32> = BTreeMap::new();
        let mut seed_flares = 0;
        for feud in &run.feuds {
            check_text(&feud.text);
            match feud.kind {
                "born" => {
                    born += 1;
                    first_feud.entry(feud.pair).or_insert(feud.year);
                }
                "flared" => {
                    flared += 1;
                    seed_flares += 1;
                    *flares_by_pair.entry(feud.pair).or_default() += 1;
                }
                _ => ended += 1,
            }
        }
        for (&pair, &year) in &first_feud {
            if run.wars.iter().any(|(war_year, civs)| {
                *war_year >= year && civs.contains(&pair.0) && civs.contains(&pair.1)
            }) {
                wars_after_feud += 1;
            }
        }
        eprintln!(
            "seed {seed}: {} feuds, {seed_flares} flares, {} war events",
            run.feuds.len(),
            run.wars.len()
        );
    }
    eprintln!("born {born}, flared {flared}, ended {ended}");
    eprintln!("flares by pair: {flares_by_pair:?}");
    assert!(born >= 1, "no lasting feud ever began");
    assert!(flared >= 2, "feuds never flared");
    assert!(
        flares_by_pair.values().any(|&count| count >= 2),
        "no feud flared more than once"
    );
    assert!(wars_after_feud >= 1, "no feud was ever followed by a war");
}

#[test]
fn rival_pair_history_is_deterministic() {
    let mut a = Sim::new(42);
    let mut b = Sim::new(42);
    for year in 1..=2_000 {
        a.tick();
        b.tick();
        assert_eq!(
            a.state_hash(),
            b.state_hash(),
            "hash differs in year {year}"
        );
        assert_eq!(
            a.take_changes_json(),
            b.take_changes_json(),
            "changes differ in year {year}"
        );
    }
}
