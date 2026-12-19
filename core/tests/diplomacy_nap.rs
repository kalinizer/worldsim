//! Non-aggression pacts: signed in peace, kept for a term, and ended with a sober word.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [1, 7, 42];
const DIPLOMACY: u64 = 2;
const WAR: u64 = 4;
const SIGN_WHY: &str = "a pledge not to make war";
const END_WHY: &str = "the agreed term ran out";
const BREAK_WHY: &str = "one side broke its word";
const TERM_LOW: i32 = 30;
const TERM_HIGH: i32 = 60;

#[derive(Default, Debug, PartialEq)]
struct Counts {
    signings: usize,
    expiries: usize,
    violations: usize,
    notes: usize,
}

#[derive(Debug, PartialEq)]
struct Report {
    events: Vec<(i32, String, String, Vec<u64>)>,
    counts: Counts,
    hash: String,
}

fn check_text(text: &str, at: &str) {
    assert!(text.chars().count() <= 120, "{at}: too long: {text}");
    assert!(text.ends_with('.'), "{at}: no full stop: {text}");
    assert!(!text.contains("**"), "{at}: double asterisk: {text}");
    assert!(!text.contains("  "), "{at}: double space: {text}");
    assert!(!text.contains('\u{2014}'), "{at}: em dash: {text}");
    let stars = text.matches('*').count();
    assert!(
        stars >= 4 && stars.is_multiple_of(2),
        "{at}: names not in asterisks: {text}"
    );
    assert!(
        text.contains("non-aggression pact"),
        "{at}: does not name the pact: {text}"
    );
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut events = Vec::new();
    let mut counts = Counts::default();
    let mut active: BTreeMap<(u64, u64), i32> = BTreeMap::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let why = event["why"].as_str().unwrap_or("");
            if !matches!(why, SIGN_WHY | END_WHY | BREAK_WHY) {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            let at = format!("seed {seed}, year {year}: {text}");
            assert_eq!(event["type"].as_u64(), Some(DIPLOMACY), "{at}");
            assert_eq!(event["major"].as_bool(), Some(false), "{at}");
            assert!(
                event["region"].as_u64().is_some_and(|region| region >= 1),
                "{at}"
            );
            check_text(text, &at);
            let civs = event["civs"].as_array().unwrap();
            assert_eq!(civs.len(), 2, "{at}");
            let first = civs[0].as_u64().unwrap();
            let second = civs[1].as_u64().unwrap();
            assert_ne!(first, second, "{at}");
            let pair = (first.min(second), first.max(second));
            match why {
                SIGN_WHY => {
                    counts.signings += 1;
                    assert!(
                        !active.contains_key(&pair),
                        "{at}: a second non-aggression pact while one held"
                    );
                    active.insert(pair, year);
                    let id = u16::try_from(pair.0).expect("a civ id fits in u16");
                    let detail: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
                    let relation = detail["relations"]
                        .as_array()
                        .unwrap()
                        .iter()
                        .find(|relation| relation["civ"].as_u64() == Some(pair.1));
                    if let Some(relation) = relation
                        && relation["status"].as_u64() != Some(WAR)
                    {
                        let note = relation["note"].as_str().unwrap_or("");
                        assert!(
                            note.contains("Non-aggression until"),
                            "{at}: relation note was {note}"
                        );
                        counts.notes += 1;
                    }
                }
                END_WHY => {
                    counts.expiries += 1;
                    let signed = active.remove(&pair).unwrap_or_else(|| {
                        panic!("{at}: a non-aggression pact expired without being signed")
                    });
                    let term = year - signed;
                    assert!(
                        (TERM_LOW..=TERM_HIGH).contains(&term),
                        "{at}: term was {term} years"
                    );
                }
                BREAK_WHY => {
                    counts.violations += 1;
                    let signed = active.remove(&pair).unwrap_or_else(|| {
                        panic!("{at}: a non-aggression pact broke without being signed")
                    });
                    let held = year - signed;
                    assert!(
                        (1..=TERM_HIGH).contains(&held),
                        "{at}: pact broke after {held} years"
                    );
                }
                _ => unreachable!(),
            }
            events.push((year, why.to_owned(), text.to_owned(), vec![pair.0, pair.1]));
        }
    }
    Report {
        events,
        counts,
        hash: sim.state_hash(),
    }
}

#[test]
fn non_aggression_pacts_are_signed_kept_and_ended_soberly() {
    let mut total = Counts::default();
    for seed in SEEDS {
        let report = run(seed);
        println!("seed {seed}: {:?}", report.counts);
        assert!(
            report.events.len() <= 250,
            "seed {seed}: {} pact events is too many",
            report.events.len()
        );
        total.signings += report.counts.signings;
        total.expiries += report.counts.expiries;
        total.violations += report.counts.violations;
        total.notes += report.counts.notes;
    }
    assert!(total.signings > 0, "no non-aggression pact was signed");
    assert!(total.expiries > 0, "no non-aggression pact ran its term");
    assert!(total.notes > 0, "no relation showed a non-aggression pact");
    assert!(
        total.violations <= total.signings,
        "more broken pacts than signed ones"
    );
}

#[test]
fn the_same_seed_signs_the_same_pacts() {
    let a = run(42);
    let b = run(42);
    assert!(
        a.counts.signings > 0,
        "seed 42 signed no non-aggression pact"
    );
    assert_eq!(a, b);
}
