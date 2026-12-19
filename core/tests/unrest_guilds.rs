//! Guilds of craft realms resist new machines when the Industrial Age arrives.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::{Sim, contract};

/// Runs a world to 2,500 CE. Returns how many guild resistance events it saw and how many
/// craft realms entered the Industrial Age.
fn scan(seed: u32) -> (usize, usize) {
    let mut sim = Sim::new(seed);
    let mut civs: BTreeMap<u64, (u64, u64)> = BTreeMap::new();
    let mut transitions: BTreeSet<(u64, i32)> = BTreeSet::new();
    let mut reported: BTreeSet<(u64, i32)> = BTreeSet::new();
    let mut events = 0;
    for _ in 0..5_500 {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            let id = civ["id"].as_u64().unwrap();
            let age = civ["age"].as_u64().unwrap();
            let path = civ["path"].as_u64().unwrap();
            let before = civs.insert(id, (age, path));
            if path == u64::from(contract::path::CRAFTS)
                && age == u64::from(contract::age::INDUSTRIAL)
                && before.is_some_and(|(old_age, _)| old_age < age)
            {
                transitions.insert((id, year));
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            let lower = text.to_lowercase();
            if !(lower.contains("guilds") && lower.contains("machines")) {
                continue;
            }
            events += 1;
            let at = format!("seed {seed}, year {year}: {text}");
            assert_eq!(
                event["type"].as_u64().unwrap(),
                u64::from(contract::event::ECONOMY),
                "{at}"
            );
            assert_eq!(event["major"], false, "{at}");
            assert!(text.chars().count() <= 120, "{at}");
            assert!(text.ends_with('.'), "{at}");
            assert!(!text.contains("**") && !text.contains("  "), "{at}");
            assert!(!text.contains('\u{2014}'), "{at}");
            let stars = text.matches('*').count();
            assert!(stars >= 2 && stars % 2 == 0, "{at}");
            let named = event["civs"].as_array().unwrap();
            assert_eq!(named.len(), 1, "{at}");
            let civ = named[0].as_u64().unwrap();
            let &(age, path) = civs
                .get(&civ)
                .unwrap_or_else(|| panic!("{at}: unknown civ {civ}"));
            assert_eq!(
                path,
                u64::from(contract::path::CRAFTS),
                "{at}: not a craft realm"
            );
            assert_eq!(
                age,
                u64::from(contract::age::INDUSTRIAL),
                "{at}: not entering the Industrial Age"
            );
            assert!(
                transitions.contains(&(civ, year)),
                "{at}: no craft transition this year"
            );
            assert!(
                reported.insert((civ, year)),
                "{at}: guild resistance repeated in one year"
            );
            let cause = event["cause"].as_u64().unwrap_or(0);
            assert!(cause != 0 && cause < event["id"].as_u64().unwrap(), "{at}");
            let why = event["why"].as_str().unwrap_or("");
            assert!(
                !why.is_empty()
                    && why.chars().count() <= 60
                    && !why.ends_with('.')
                    && why.chars().next().unwrap().is_lowercase(),
                "{at}: bad why {why:?}"
            );
        }
    }
    (events, transitions.len())
}

#[test]
fn craft_guilds_resist_entering_the_industrial_age() {
    let mut seen = 0;
    for seed in [2, 3, 7, 42] {
        let (events, transitions) = scan(seed);
        assert!(
            events <= transitions,
            "seed {seed}: {events} guild events for {transitions} craft transitions"
        );
        seen += events;
    }
    assert!(seen >= 1, "no craft realm entered the Industrial Age");
}

#[test]
fn guild_resistance_keeps_history_deterministic() {
    let (mut a, mut b) = (Sim::new(3), Sim::new(3));
    for _ in 0..5_500 {
        a.tick();
        b.tick();
        a.take_changes_json();
        b.take_changes_json();
        assert_eq!(a.state_hash(), b.state_hash());
    }
}
