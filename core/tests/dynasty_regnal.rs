//! 0458: heirs are often named for earlier rulers, and a repeated name carries a number.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

fn number(name: &str) -> Option<&str> {
    let (_, last) = name.rsplit_once(' ')?;
    last.chars().all(|c| "IVXLC".contains(c)).then_some(last)
}

#[test]
fn repeated_names_of_rulers_carry_numbers() {
    let mut sim = Sim::new(42);
    let mut names: BTreeMap<u64, String> = BTreeMap::new();
    for _ in 0..1_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for person in changes["persons"].as_array().unwrap() {
            names.insert(
                person["id"].as_u64().unwrap(),
                person["name"].as_str().unwrap().to_owned(),
            );
        }
    }
    let numbered: Vec<&String> = names
        .values()
        .filter(|name| number(name).is_some())
        .collect();
    assert!(
        numbered.len() >= 5,
        "only {} numbered rulers: {numbered:?}",
        numbered.len()
    );
    assert!(
        numbered.iter().any(|name| number(name) != Some("II")),
        "some names come back more than twice"
    );
    for name in &numbered {
        assert_ne!(
            number(name),
            Some("I"),
            "the first of a name has no number: {name}"
        );
    }
}
