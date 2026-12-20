//! World settings: the same settings always give the same world, and defaults give the plain world.

use serde_json::Value;
use world_sim_core::Sim;

fn info(seed: u32, settings: &str) -> Value {
    serde_json::from_str(&Sim::with_settings(seed, settings).world_json()).unwrap()
}

#[test]
fn defaults_are_the_plain_world() {
    for seed in [3, 42] {
        let (a, b) = (
            info(seed, "{}"),
            serde_json::from_str::<Value>(&Sim::new(seed).world_json()).unwrap(),
        );
        assert_eq!(a, b);
        assert_eq!(a["retries"], 0);
    }
}

#[test]
fn settings_are_reported_and_deterministic() {
    let json = r#"{"land":0.5,"continents":2,"temperature":-1,"rain":0.5,"age":0.1}"#;
    let (a, b) = (info(11, json), info(11, json));
    assert_eq!(a, b);
    assert_eq!(a["settings"]["land"], 0.5);
    assert_eq!(a["settings"]["continents"], 2);
    assert_eq!(a["settings"]["temperature"], -1.0);
    assert!(a["retries"].as_u64().unwrap() <= 8);
    assert_ne!(a["regions"], info(11, "{}")["regions"]);
}

#[test]
fn nonsense_settings_fall_back() {
    assert_eq!(info(5, "not json"), info(5, "{}"));
    let wild = info(5, r#"{"land":50,"continents":99}"#);
    assert_eq!(wild["settings"]["land"], 0.6);
    assert_eq!(wild["settings"]["continents"], 8);
}

#[test]
fn a_world_with_settings_runs_a_history() {
    let mut a = Sim::with_settings(8, r#"{"land":0.25,"temperature":0.5}"#);
    let mut b = Sim::with_settings(8, r#"{"land":0.25,"temperature":0.5}"#);
    for _ in 0..300 {
        a.tick();
        b.tick();
    }
    assert_eq!(a.state_hash(), b.state_hash());
}

/// 1114: a history seed apart from the map seed keeps the map and changes what happens on it.
#[test]
fn history_seed_keeps_the_map_and_changes_history() {
    let plain = Sim::new(42);
    let same = Sim::with_settings(42, r#"{"history":42}"#);
    assert_eq!(
        plain.state_hash(),
        same.state_hash(),
        "the map's own seed is the default"
    );

    let mut a = Sim::new(42);
    let mut b = Sim::with_settings(42, r#"{"history":7}"#);
    let world_a: serde_json::Value = serde_json::from_str(&a.world_json()).unwrap();
    let world_b: serde_json::Value = serde_json::from_str(&b.world_json()).unwrap();
    assert_eq!(world_a["name"], world_b["name"]);
    assert_eq!(world_a["regions"], world_b["regions"], "same map");
    assert_eq!(world_b["settings"]["history"], 7);
    let count = world_a["regionCount"].as_u64().unwrap() as usize;
    for region in 1..=count {
        assert_eq!(a.area(region), b.area(region));
        assert!((a.fertility(region) - b.fertility(region)).abs() < f64::EPSILON);
    }
    for _ in 0..300 {
        a.tick();
        b.tick();
    }
    assert_ne!(a.state_hash(), b.state_hash(), "another history");
    let names = |sim: &mut Sim| {
        let changes: serde_json::Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        changes["events"]
            .as_array()
            .unwrap()
            .iter()
            .map(|e| e["text"].as_str().unwrap().to_owned())
            .collect::<Vec<_>>()
    };
    assert_ne!(names(&mut a), names(&mut b));
    // The same pair of seeds always gives the same history.
    let mut c = Sim::with_settings(42, r#"{"history":7}"#);
    for _ in 0..300 {
        c.tick();
    }
    assert_eq!(b.state_hash(), c.state_hash());
}

/// The starting peoples belong to the map: any history seed starts with the same tribes in the
/// same places, and only what they do afterwards differs.
#[test]
fn the_same_map_starts_with_the_same_peoples() {
    let start = |settings: &str| {
        let mut sim = Sim::with_settings(42, settings);
        let changes: serde_json::Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        let civs: Vec<_> = changes["civs"]
            .as_array()
            .unwrap()
            .iter()
            .map(|c| (c["id"].clone(), c["name"].clone(), c["capital"].clone()))
            .collect();
        let camps: Vec<_> = changes["settlements"]
            .as_array()
            .unwrap()
            .iter()
            .map(|s| (s["id"].clone(), s["x"].clone(), s["y"].clone()))
            .collect();
        (civs, camps)
    };
    let (civs, camps) = start("{}");
    assert!(civs.len() > 10, "a world starts with many tribes");
    for history in [7, 1234, 99] {
        let (other_civs, other_camps) = start(&format!(r#"{{"history":{history}}}"#));
        assert_eq!(civs, other_civs, "history {history}: same tribes");
        assert_eq!(camps, other_camps, "history {history}: same camps");
    }
}

/// 0007: the scheduler answers from the date alone, a year per tick for now.
#[test]
fn ticks_are_a_year_long_until_the_era_table_changes() {
    let mut sim = Sim::new(3);
    for _ in 0..50 {
        assert_eq!(sim.tick_twelfths(), 12);
        let before = sim.year();
        sim.tick();
        assert_eq!(sim.year(), before + 1);
    }
}
