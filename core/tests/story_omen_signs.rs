//! 0810: omens carry the sign their own culture read into the trouble.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn omens_carry_a_culture_sign() {
    let mut omens = 0;
    let mut signs = std::collections::BTreeSet::new();
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        for _ in 0..3_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                if note["kind"] != 0 {
                    continue;
                }
                let text = note["text"].as_str().unwrap();
                omens += 1;
                // Trouble omens end with the culture's sign; other omens, such as stalled learning, do not.
                if let Some((_, sign)) = text.rsplit_once(". Its ") {
                    assert!(sign.ends_with('.'), "{text}");
                    signs.insert(sign.to_owned());
                }
            }
        }
    }
    eprintln!("{omens} omens, {} different signs", signs.len());
    assert!(omens > 5);
    assert!(!signs.is_empty(), "no omen carried a sign");
    assert!(signs.len() >= 3, "cultures read different signs");
}
