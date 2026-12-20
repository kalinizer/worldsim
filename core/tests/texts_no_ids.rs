//! 0874: chronicle lines hold names, never ids, dice state or leftovers from code.

use serde_json::Value;
use world_sim_core::Sim;

/// Signs of something that is not meant for a reader.
fn leak(text: &str) -> Option<&'static str> {
    const MARKS: [(&str, &str); 9] = [
        ("{", "a template brace"),
        ("}", "a template brace"),
        ("Some(", "a Rust option"),
        ("None", "a Rust option"),
        ("NaN", "not a number"),
        ("inf ", "infinity"),
        ("#", "an id mark"),
        ("\\", "an escape"),
        ("_", "a code name"),
    ];
    if let Some((_, why)) = MARKS.iter().find(|(mark, _)| text.contains(mark)) {
        return Some(why);
    }
    // A run of more than nine digits is a hash, a seed or an id, never a count a scribe writes.
    let mut run = 0;
    for c in text.chars() {
        run = if c.is_ascii_digit() { run + 1 } else { 0 };
        if run > 9 {
            return Some("a long number");
        }
    }
    None
}

#[test]
fn chronicle_lines_hold_no_ids_or_code() {
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                for field in ["text", "why"] {
                    let text = event[field].as_str().unwrap_or("");
                    if let Some(why) = leak(text) {
                        panic!(
                            "seed {seed}, {}: {why} in the {field}: {text}",
                            event["year"]
                        );
                    }
                }
            }
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap();
                if let Some(why) = leak(text) {
                    panic!(
                        "seed {seed}, {}: {why} in a story note: {text}",
                        note["year"]
                    );
                }
            }
        }
    }
}
