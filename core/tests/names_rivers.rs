//! Rivers are named in the words of the people who first settled their source.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

fn world(seed: u32) -> Value {
    serde_json::from_str(&Sim::new(seed).world_json()).unwrap()
}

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

/// The names of rivers on the map. The label's last word is the map's own,
/// like "Sea of"; the name before it comes from the culture.
fn rivers(world: &Value) -> Vec<String> {
    world["labels"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|label| label["kind"] == "sea")
        .filter_map(|label| label["text"].as_str().unwrap().strip_suffix(" River"))
        .map(str::to_owned)
        .collect()
}

#[test]
fn rivers_are_named_in_a_culture_tongue() {
    for seed in 1..=12 {
        let data = world(seed);
        let names = rivers(&data);
        assert!(!names.is_empty(), "seed {seed}: no river names");
        let mut seen = BTreeSet::new();
        for name in names {
            assert!(name.len() >= 3, "seed {seed}: {name} is too short");
            assert!(
                name.starts_with(|c: char| c.is_ascii_uppercase()),
                "seed {seed}: {name} has no capital"
            );
            assert!(
                name.chars().skip(1).all(|c| c.is_ascii_lowercase()),
                "seed {seed}: {name} is not title case"
            );
            assert!(pronounced(&name), "seed {seed}: {name} is hard to say");
            assert!(seen.insert(name.clone()), "seed {seed}: {name} came twice");
        }
    }
}

#[test]
fn river_names_stay_the_same() {
    for seed in [42, 7] {
        let start = world(seed);
        assert_eq!(start["labels"], world(seed)["labels"], "seed {seed}");
        let (mut sim, mut other) = (Sim::new(seed), Sim::new(seed));
        for _ in 0..50 {
            sim.tick();
            other.tick();
        }
        assert_eq!(sim.state_hash(), other.state_hash(), "seed {seed}");
        let later: Value = serde_json::from_str(&sim.world_json()).unwrap();
        assert_eq!(later["labels"], start["labels"], "seed {seed}");
    }
}
