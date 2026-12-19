//! Generated names avoid impossible consonant pile-ups.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 2_000;
const SEEDS: [u32; 3] = [7, 42, 2_024];

fn is_vowel(letter: char) -> bool {
    matches!(letter, 'a' | 'e' | 'i' | 'o' | 'u' | 'y')
}

fn pronounced(name: &str) -> bool {
    let mut has_vowel = false;
    let mut consonants = 0u8;
    for letter in name.chars() {
        let letter = letter.to_ascii_lowercase();
        if !letter.is_ascii_alphabetic() {
            return false;
        }
        if is_vowel(letter) {
            has_vowel = true;
            consonants = 0;
        } else {
            consonants += 1;
            if consonants > 3 {
                return false;
            }
        }
    }
    has_vowel
}

fn check(name: &str, at: &str) {
    // Successor realms are named "New X" on purpose (realms.rs), so check word by word.
    if let Some((first, rest)) = name.split_once(' ') {
        check(first, at);
        check(rest, at);
        return;
    }
    // Restored realms carry a number ("Kesh II").
    if name.chars().all(|c| "IVXLC".contains(c)) {
        return;
    }
    assert!(
        name.starts_with(|c: char| c.is_ascii_uppercase()),
        "{at}: {name} has no capital"
    );
    assert!(
        name.chars().skip(1).all(|c| c.is_ascii_lowercase()),
        "{at}: {name} is not title case"
    );
    assert!(pronounced(name), "{at}: {name} is hard to say");
}

fn check_seed(seed: u32) {
    let mut sim = Sim::new(seed);
    let world: Value = serde_json::from_str(&sim.world_json()).unwrap();
    let world_name = world["name"].as_str().unwrap();
    check(world_name, &format!("seed {seed}: world"));

    let mut regions = BTreeSet::new();
    for region in world["regions"].as_array().unwrap() {
        let name = region["name"].as_str().unwrap();
        check(name, &format!("seed {seed}: region"));
        regions.insert(name.to_owned());
    }
    assert!(
        regions.len() >= 20,
        "seed {seed}: only {} regions",
        regions.len()
    );

    let mut towns = BTreeSet::new();
    let mut civs = BTreeSet::new();
    let mut folks = BTreeSet::new();
    let mut persons = BTreeSet::new();
    let mut houses = BTreeSet::new();
    for step in 0..=YEARS {
        if step > 0 {
            sim.tick();
        }
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            let name = civ["name"].as_str().unwrap();
            if civs.insert(name.to_owned()) {
                check(name, &format!("seed {seed}, {year}: civ"));
            }
        }
        for folk in changes["folks"].as_array().unwrap() {
            let name = folk["name"].as_str().unwrap();
            if folks.insert(name.to_owned()) {
                check(name, &format!("seed {seed}, {year}: folk"));
            }
        }
        for person in changes["persons"].as_array().unwrap() {
            let name = person["name"].as_str().unwrap();
            if persons.insert(name.to_owned()) {
                check(name, &format!("seed {seed}, {year}: person"));
            }
            let house = person["house"].as_str().unwrap();
            if !house.is_empty() && houses.insert(house.to_owned()) {
                check(house, &format!("seed {seed}, {year}: house"));
            }
        }
        for town in changes["settlements"].as_array().unwrap() {
            if !town["formerNames"].as_array().unwrap().is_empty() {
                continue;
            }
            let id = town["id"].as_u64().unwrap();
            if towns.insert(id) {
                let name = town["name"].as_str().unwrap();
                let base = name.strip_suffix(" camp").unwrap_or(name);
                check(base, &format!("seed {seed}, {year}: settlement"));
            }
        }
    }

    assert!(!civs.is_empty(), "seed {seed}: no civs seen");
    assert!(!folks.is_empty(), "seed {seed}: no folks seen");
    assert!(
        persons.len() >= 5,
        "seed {seed}: only {} persons",
        persons.len()
    );
    assert!(!houses.is_empty(), "seed {seed}: no house names seen");
}

#[test]
fn generated_names_are_pronounceable() {
    for seed in SEEDS {
        check_seed(seed);
    }
}
