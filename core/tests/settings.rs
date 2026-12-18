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
