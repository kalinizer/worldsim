//! 0104: long droughts get a name, an ending and a memory.

use serde_json::Value;
use world_sim_core::Sim;

const NAMES: [&str; 5] = [
    "Long Drought",
    "Great Thirst",
    "Dry Years",
    "Years of Dust",
    "Burning Years",
];

#[test]
fn long_droughts_are_named_and_remembered() {
    let (mut named, mut ended, mut remembered) = (0, 0, 0);
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        let mut long = 0;
        for _ in 0..3_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                let why = event["why"].as_str().unwrap_or("");
                if why
                    .strip_prefix("rain failed for ")
                    .and_then(|w| w.strip_suffix(" years"))
                    .and_then(|n| n.parse::<u32>().ok())
                    .is_some_and(|n| n >= 7)
                {
                    long += 1;
                }
            }
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if !NAMES.iter().any(|n| text.contains(n)) {
                    continue;
                }
                assert_eq!(note["kind"], 4, "a drought note is a legend: {text}");
                assert!(!text.contains("of ."), "the place has a name: {text}");
                if text.contains("century") || text.contains("hundred years") {
                    remembered += 1;
                } else {
                    ended += 1;
                }
            }
        }
        named += long;
    }
    assert!(named > 0, "no long drought in two worlds");
    assert!(ended > 0, "no drought ended with a note");
    assert!(ended <= named, "{ended} endings for {named} droughts");
    assert!(remembered <= ended);
}
