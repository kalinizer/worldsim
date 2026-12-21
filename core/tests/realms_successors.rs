//! Realms born from a fallen empire's towns take directional names from it.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [7, 11, 42];
const FOUNDING: u64 = 1;

/// Runs a world and checks every renamed realm is a successor of a realm that fell just before.
fn scan(seed: u32) -> usize {
    let mut sim = Sim::new(seed);
    let mut names: BTreeMap<u64, String> = BTreeMap::new();
    let mut records: BTreeMap<u64, Value> = BTreeMap::new();
    let mut successors = 0;
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        let events = changes["events"].as_array().unwrap();

        let mut renamed: Vec<(u64, String, String)> = Vec::new();
        for civ in changes["civs"].as_array().unwrap() {
            let id = civ["id"].as_u64().unwrap();
            let name = civ["name"].as_str().unwrap().to_owned();
            if let Some(old) = names.insert(id, name.clone())
                && old != name
            {
                renamed.push((id, old, name));
            }
            records.insert(id, civ.clone());
        }

        for (id, _old, new_name) in renamed {
            let at = format!("seed {seed}, year {year}, civ {id}");
            let civ = &records[&id];
            assert_eq!(
                civ["foundedYear"].as_i64(),
                Some(year - 1),
                "{at}: successor renamed in the wrong year"
            );
            let event = events
                .iter()
                .find(|event| {
                    event["type"] == FOUNDING
                        && event["text"]
                            .as_str()
                            .is_some_and(|text| text.contains(&format!("*{new_name}*")))
                })
                .unwrap_or_else(|| panic!("{at}: no founding event for *{new_name}*"));
            let text = event["text"].as_str().unwrap();
            assert!(text.chars().count() <= 120, "{at}: {text}");
            assert!(text.ends_with('.'), "{at}: {text}");
            assert!(!text.contains("**") && !text.contains("  "), "{at}: {text}");
            assert!(!text.contains('\u{2014}'), "{at}: {text}");
            assert_eq!(text.matches('*').count() % 2, 0, "{at}: {text}");
            assert_eq!(event["major"], false, "{at}: {text}");

            let named = event["civs"].as_array().unwrap();
            assert_eq!(named.len(), 2, "{at}: {text}");
            assert_eq!(named[0].as_u64(), Some(id), "{at}: {text}");
            let parent_id = named[1].as_u64().unwrap();
            let parent = records
                .get(&parent_id)
                .unwrap_or_else(|| panic!("{at}: unknown parent {parent_id}"));
            let parent_name = parent["name"].as_str().unwrap();
            assert_eq!(
                parent["endedYear"].as_i64(),
                Some(year - 1),
                "{at}: parent did not fall the year before"
            );

            let rest = ["Eastern ", "Western ", "Northern ", "Southern ", "New "]
                .into_iter()
                .find_map(|prefix| new_name.strip_prefix(prefix))
                .unwrap_or_else(|| panic!("{at}: {new_name:?} is not a derived name"));
            // Heirs of heirs take the parent's root name, without earlier prefixes or numbers.
            let root = root_of(parent_name);
            assert!(
                rest == root || rest.starts_with(&format!("{root} ")),
                "{at}: {new_name:?} is not named after *{parent_name}*"
            );
            assert!(
                !new_name.contains("New New"),
                "{at}: {new_name:?} piles up prefixes"
            );
            assert!(text.contains(&format!("*{parent_name}*")), "{at}: {text}");
            assert!(
                names
                    .iter()
                    .all(|(other, name)| *other == id || name != &new_name),
                "{at}: duplicate name {new_name:?}"
            );
            successors += 1;
        }
    }
    successors
}

#[test]
fn successor_realms_take_names_of_fallen_empires() {
    let mut total = 0;
    for seed in SEEDS {
        let count = scan(seed);
        println!("seed {seed}: {count} successor realms named");
        total += count;
    }
    assert!(total >= 1, "no successor realms were named");
}

#[test]
fn successor_names_are_deterministic() {
    let (mut a, mut b) = (Sim::new(7), Sim::new(7));
    for _ in 0..YEARS {
        a.tick();
        b.tick();
        a.take_changes_json();
        b.take_changes_json();
        assert_eq!(a.state_hash(), b.state_hash());
    }
}

/// "New Western Hesker II" gives "Hesker", as the core names heirs of heirs.
fn root_of(name: &str) -> &str {
    let mut rest = name;
    while let Some(next) = ["New ", "Northern ", "Southern ", "Eastern ", "Western "]
        .iter()
        .find_map(|p| rest.strip_prefix(p))
    {
        if next.is_empty() {
            break;
        }
        rest = next;
    }
    match rest.rsplit_once(' ') {
        Some((head, tail))
            if !head.is_empty()
                && !tail.is_empty()
                && tail.chars().all(|c| matches!(c, 'I' | 'V' | 'X' | 'L')) =>
        {
            head
        }
        _ => rest,
    }
}
