//! Epic poems inspired by great events.

use std::collections::BTreeSet;

use serde_json::Value;
use world_sim_core::Sim;

struct Run {
    epics: Vec<(i32, String)>,
    hash: String,
}

fn run(seed: u32, years: usize) -> Run {
    let mut sim = Sim::new(seed);
    let mut epics = Vec::new();
    for _ in 0..years {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if event["type"].as_u64() == Some(7) && text.contains(", an epic") {
                epics.push((year, text.to_owned()));
            }
        }
    }
    Run {
        epics,
        hash: sim.state_hash(),
    }
}

/// The work title, always the starred name starting with "The".
fn title(text: &str) -> Option<&str> {
    let start = text.find("*The ")? + 1;
    let rest = &text[start..];
    let end = rest.find('*')?;
    Some(&rest[..end])
}

#[test]
fn epics_are_named_and_well_formed() {
    for seed in [42, 7, 9_127] {
        let world = run(seed, 5_500);
        println!("seed {seed}: {} epics", world.epics.len());
        assert!(!world.epics.is_empty(), "seed {seed}: no epics");
        assert!(world.epics.len() <= 24, "seed {seed}: too many epics");
        let mut names = BTreeSet::new();
        for (year, text) in &world.epics {
            assert!(text.chars().count() <= 120, "{year}: {text}");
            assert!(text.ends_with('.'), "{year}: {text}");
            assert!(!text.contains("**"), "{year}: {text}");
            assert!(!text.contains("  "), "{year}: {text}");
            assert!(!text.contains('—'), "{year}: {text}");
            assert!(!text.contains('{') && !text.contains('}'), "{year}: {text}");
            let stars = text.matches('*').count();
            assert!(stars >= 4 && stars % 2 == 0, "{year}: {text}");
            let name = title(text).unwrap_or_else(|| panic!("no work title: {text}"));
            assert!(names.insert(name.to_owned()), "repeated title in {text}");
        }
    }
}

#[test]
fn epic_history_is_deterministic() {
    let a = run(42, 5_500);
    let b = run(42, 5_500);
    assert_eq!(a.hash, b.hash);
    assert_eq!(a.epics, b.epics);
    assert!(!a.epics.is_empty());
}
