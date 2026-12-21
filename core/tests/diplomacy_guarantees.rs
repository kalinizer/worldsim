//! Guarantees of independence: promised in peace, honored in war, and ended by a fall.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [1, 7, 42];
const DIPLOMACY: u64 = 2;
const WAR: u64 = 0;
const GIVEN_WHY: &str = "a promise to keep a realm independent";
const FIGHT_WHY: &str = "a guarantee of independence";
const NAP_SIGN: &str = "a pledge not to make war";
const NAP_END: &str = "the agreed term ran out";
const NAP_BREAK: &str = "one side broke its word";
/// The longest a guarantee holds.
const TERM_HIGH: i64 = 130;

#[derive(Default, Debug, PartialEq)]
struct Counts {
    given: usize,
    fights: usize,
}

fn pair(a: u64, b: u64) -> (u64, u64) {
    (a.min(b), a.max(b))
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
}

fn run(seed: u32) -> (Counts, Vec<String>, String) {
    let mut sim = Sim::new(seed);
    let mut counts = Counts::default();
    let mut told = Vec::new();
    // The promise each pair last made, and the non-aggression pacts standing this year.
    let mut promised: BTreeMap<(u64, u64), i64> = BTreeMap::new();
    let mut naps: BTreeMap<(u64, u64), i64> = BTreeMap::new();
    let mut dead: BTreeMap<u64, i64> = BTreeMap::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            let id = civ["id"].as_u64().unwrap();
            if !civ["endedYear"].is_null() {
                dead.entry(id).or_insert(year);
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let why = event["why"].as_str().unwrap_or("");
            let text = event["text"].as_str().unwrap();
            let civs: Vec<u64> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|civ| civ.as_u64().unwrap())
                .collect();
            match why {
                NAP_SIGN => {
                    naps.insert(pair(civs[0], civs[1]), year);
                }
                NAP_END | NAP_BREAK => {
                    naps.remove(&pair(civs[0], civs[1]));
                }
                GIVEN_WHY => {
                    let at = format!("seed {seed}, year {year}: {text}");
                    check_text(text, &at);
                    assert_eq!(event["type"].as_u64(), Some(DIPLOMACY), "{at}");
                    assert_eq!(event["major"].as_bool(), Some(false), "{at}");
                    assert!(event["region"].as_u64().is_some_and(|r| r >= 1), "{at}");
                    assert_eq!(civs.len(), 2, "{at}");
                    assert_ne!(civs[0], civs[1], "{at}");
                    for &civ in &civs {
                        assert!(
                            dead.get(&civ).is_none_or(|&when| when >= year),
                            "{at}: the promise named the dead"
                        );
                    }
                    counts.given += 1;
                    promised.insert(pair(civs[0], civs[1]), year);
                    told.push(format!("{year} given {text}"));
                }
                FIGHT_WHY => {
                    let at = format!("seed {seed}, year {year}: {text}");
                    check_text(text, &at);
                    assert_eq!(event["type"].as_u64(), Some(WAR), "{at}");
                    assert_eq!(event["major"].as_bool(), Some(false), "{at}");
                    assert!(event["region"].as_u64().is_some_and(|r| r >= 1), "{at}");
                    assert_eq!(civs.len(), 3, "{at}");
                    let (patron, attacker, client) = (civs[0], civs[1], civs[2]);
                    let since = promised
                        .get(&pair(patron, client))
                        .copied()
                        .unwrap_or_else(|| {
                            panic!("{at}: a guarantor fought with no promise standing")
                        });
                    assert!(
                        year - since <= TERM_HIGH,
                        "{at}: the promise was {} years old",
                        year - since
                    );
                    assert!(
                        dead.get(&patron).is_none_or(|&when| when >= year),
                        "{at}: a dead guarantor fought"
                    );
                    assert!(
                        dead.get(&client).is_none_or(|&when| when >= year),
                        "{at}: it fought for the dead"
                    );
                    assert_ne!(patron, attacker, "{at}");
                    assert_ne!(patron, client, "{at}");
                    assert_ne!(attacker, client, "{at}");
                    assert!(
                        !naps.contains_key(&pair(patron, attacker)),
                        "{at}: it broke a non-aggression pact"
                    );
                    counts.fights += 1;
                    told.push(format!("{year} fought {text}"));
                }
                _ => {}
            }
        }
    }
    (counts, told, sim.state_hash())
}

#[test]
fn guarantees_are_given_and_fought_for() {
    let mut total = Counts::default();
    for seed in SEEDS {
        let (counts, _told, _) = run(seed);
        println!("seed {seed}: {counts:?}");
        assert!(counts.given > 0, "seed {seed}: no guarantee was given");
        total.given += counts.given;
        total.fights += counts.fights;
    }
    assert!(total.fights > 0, "no guarantor ever fought for a client");
}

#[test]
fn the_same_seed_gives_the_same_guarantees() {
    let first = run(42);
    let second = run(42);
    assert!(first.0.given > 0, "seed 42 gave no guarantee");
    assert_eq!(first, second);
}
