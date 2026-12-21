//! Governments shape the host: crowns raise levies, republics pay standing armies.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [7, 11, 42];
const WAR: u64 = 0;

const CHIEFDOM: u64 = 0;
const MONARCHY: u64 = 1;
const REPUBLIC: u64 = 2;
const EMPIRE: u64 = 3;
const DEMOCRACY: u64 = 4;
const DICTATORSHIP: u64 = 5;
const THEOCRACY: u64 = 6;

struct Run {
    /// Year, text, civ, epoch.
    events: Vec<(i32, String, u64, bool)>,
    hash: String,
}

fn run_seed(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let initial: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    for civ in initial["civs"].as_array().unwrap() {
        civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
    }
    let mut found = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            let lower = text.to_ascii_lowercase();
            let standing = lower.contains("standing army");
            // Only the host events of this feature. Other wars also speak of
            // levies, such as a vassal's levies sent to fight for its overlord.
            let levy = [
                "called its levies",
                "brought their levies",
                "mustered its levies",
                "gathered the levies",
            ]
            .iter()
            .any(|phrase| lower.contains(phrase));
            if event["type"] != WAR || !(standing || levy) {
                continue;
            }
            let at = format!("seed {seed}, year {year}: {text}");
            let named: Vec<u64> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|civ| civ.as_u64().unwrap())
                .collect();
            assert_eq!(named.len(), 1, "{at}");
            // The host follows the government as it stood at the start of the year.
            let civ = civs.get(&named[0]).unwrap_or_else(|| panic!("{at}"));
            let name = civ["name"].as_str().unwrap();
            assert!(text.contains(&format!("*{name}*")), "{at}");
            let government = civ["government"].as_u64().unwrap();
            if standing {
                assert!(
                    matches!(government, REPUBLIC | EMPIRE | DEMOCRACY | DICTATORSHIP),
                    "{at}: government {government}"
                );
            } else {
                assert!(
                    matches!(government, CHIEFDOM | MONARCHY | THEOCRACY),
                    "{at}: government {government}"
                );
            }
            assert!(text.chars().count() <= 120, "{at}");
            assert!(text.ends_with('.'), "{at}");
            assert_eq!(text.matches('*').count() % 2, 0, "{at}");
            assert!(!text.contains("**") && !text.contains("  "), "{at}");
            assert!(!text.contains('\u{2014}'), "{at}");
            found.push((
                year,
                text.to_owned(),
                named[0],
                event["epoch"].as_bool().unwrap_or(false),
            ));
        }
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
    }
    Run {
        events: found,
        hash: sim.state_hash(),
    }
}

#[test]
fn governments_choose_their_hosts() {
    let (mut levies, mut standing, mut seeds_with_standing) = (0, 0, 0);
    for seed in SEEDS {
        let run = run_seed(seed);
        let mine = run.events.iter().filter(|e| e.1.contains("standing army"));
        let count = mine.clone().count();
        if count > 0 {
            seeds_with_standing += 1;
            let epochs = mine.filter(|e| e.3).count();
            assert_eq!(
                epochs, 1,
                "seed {seed}: the first standing army is told once"
            );
        }
        standing += count;
        levies += run.events.len() - count;
    }
    assert!(levies > 0, "no realm ever raised levies");
    assert!(standing > 0, "no realm ever paid a standing army");
    assert!(
        seeds_with_standing > 0,
        "no world ever paid a standing army"
    );
}

#[test]
fn raising_soldiers_is_deterministic() {
    let a = run_seed(42);
    let b = run_seed(42);
    assert_eq!(a.hash, b.hash);
    assert_eq!(a.events, b.events);
}
