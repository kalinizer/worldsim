//! Great generals as named characters: a realm fields one at a time, battles are
//! named for him, his name grows, and he can fall in the field.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [7, 42, 9_127];
const YEARS: usize = 5_500;

/// Words only a named battle uses. A general's name may also be a civ's, so the
/// text has to be about fighting as well as starred.
fn battle_words(text: &str) -> bool {
    text.contains("Battle of")
        || text.contains("held the field")
        || text.contains("kept the field")
        || text.contains("threw back")
        || (text.contains("led ") && text.contains(" broke."))
        || (text.contains("host of") && text.contains("fell back"))
}

/// Words only a general's death in battle uses.
fn death_words(text: &str) -> bool {
    text.contains("fell at the Battle")
        || text.contains("died of wounds")
        || (text.contains("killed") && text.contains("led the armies"))
}

/// Words only a general's greatest fame uses.
fn fame_words(text: &str) -> bool {
    text.contains("greatest captain")
        || text.contains("name armies feared")
        || text.contains("asked no further questions")
}

#[derive(Default)]
struct Run {
    /// Full name of every general seen, by person id.
    generals: BTreeMap<u64, String>,
    /// Battle events that name a general, as (year, text).
    named: Vec<(i32, String)>,
    /// Generals killed in a battle, as (year, name).
    fallen: Vec<(i32, String)>,
    /// Events that call a general great.
    famed: usize,
    hash: String,
}

fn full_name(person: &Value) -> String {
    let name = person["name"].as_str().unwrap();
    let house = person["house"].as_str().unwrap();
    if house.is_empty() {
        name.to_owned()
    } else {
        format!("{name} {house}")
    }
}

fn is_general(person: &Value) -> bool {
    person["kind"].as_u64() == Some(1)
        && person["note"]
            .as_str()
            .is_some_and(|note| note.starts_with("general of "))
}

fn check_text(text: &str, at: &str) {
    assert!(text.chars().count() <= 120, "{at}: {text}");
    assert!(text.ends_with('.'), "{at}: {text}");
    assert!(text.matches('*').count().is_multiple_of(2), "{at}: {text}");
    assert!(!text.contains("**"), "{at}: {text}");
    assert!(!text.contains("  "), "{at}: {text}");
    assert!(!text.contains('\u{2014}'), "{at}: {text}");
}

fn run(seed: u32, years: usize) -> Run {
    let mut sim = Sim::new(seed);
    let mut run = Run::default();
    for _ in 0..years {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        // Names of the generals that died this year, to match against battle stories.
        let mut died = Vec::new();
        for person in changes["persons"].as_array().unwrap() {
            if !is_general(person) {
                continue;
            }
            let id = person["id"].as_u64().unwrap();
            let name = full_name(person);
            if person["diedYear"].is_null() {
                run.generals.insert(id, name);
            } else if run.generals.get(&id) == Some(&name) {
                died.push(name.clone());
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            let at = format!("seed {seed}, year {year}: {text}");
            check_text(text, &at);
            assert!(
                !event["civs"].as_array().unwrap().is_empty(),
                "{at}: no civ named"
            );
            let who = run
                .generals
                .values()
                .find(|name| text.contains(&format!("*{name}*")));
            if let Some(name) = who {
                if battle_words(text) {
                    run.named.push((year, text.to_owned()));
                }
                if death_words(text) && died.contains(name) {
                    run.fallen.push((year, name.clone()));
                }
                if fame_words(text) {
                    run.famed += 1;
                }
            }
        }
    }
    run.hash = sim.state_hash();
    run
}

#[test]
fn generals_win_named_battles() {
    let mut battles = 0;
    let mut fallen = 0;
    for seed in SEEDS {
        let run = run(seed, YEARS);
        println!(
            "seed {seed}: {} generals, {} named battles, {} fallen, {} famed",
            run.generals.len(),
            run.named.len(),
            run.fallen.len(),
            run.famed
        );
        assert!(
            run.generals.len() >= 3,
            "seed {seed}: only {} generals",
            run.generals.len()
        );
        assert!(
            run.named.len() >= 3,
            "seed {seed}: only {} battles named a general",
            run.named.len()
        );
        assert!(run.famed > 0, "seed {seed}: no general was called great");
        battles += run.named.len();
        fallen += run.fallen.len();
    }
    assert!(battles >= 10, "only {battles} named battles");
    assert!(fallen >= 1, "no general ever fell in battle");
}

#[test]
fn general_history_is_deterministic() {
    let a = run(42, 4_000);
    let b = run(42, 4_000);
    assert_eq!(a.hash, b.hash);
    assert_eq!(a.named, b.named);
    assert_eq!(a.fallen, b.fallen);
    assert!(!a.named.is_empty());
}
