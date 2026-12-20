//! 0789: some great sicknesses are named for the place they started.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn some_plagues_carry_the_name_of_their_place() {
    let mut sim = Sim::new(42);
    let world: Value = serde_json::from_str(&sim.world_json()).unwrap();
    let places: Vec<String> = world["regions"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| r["name"].as_str().unwrap().to_owned())
        .collect();
    let mut named = 0;
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["type"] != 6 {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            if places.iter().any(|place| {
                [
                    "Fever", "Cough", "Flux", "Blight", "Wasting", "Rash", "Chill",
                ]
                .iter()
                .any(|noun| text.contains(&format!("{place} {noun}")))
            }) {
                named += 1;
            }
        }
    }
    assert!(
        named >= 2,
        "only {named} events name a sickness after its place"
    );
}
