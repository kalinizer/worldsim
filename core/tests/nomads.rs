//! Herders raid in hard years, unite under a khan and in the end settle or fade.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const MARKS: [(&str, &[&str]); 5] = [
    (
        "raid",
        &[
            "horsemen",
            "Hungry riders",
            "herders raided",
            "took the grain",
        ],
    ),
    (
        "union",
        &["became one host", "gave their oath", "rode out of"],
    ),
    (
        "sweep",
        &["host crossed", "swept into", "sent its horsemen"],
    ),
    (
        "end",
        &[
            "feuding clans",
            "rode home",
            "sons of",
            "took up the plow",
            "robes of",
            "tongue of",
            "gave up the saddle",
        ],
    ),
    (
        "settle",
        &[
            "sold their last mares",
            "Squeezed by",
            "grass fenced in",
            "Muskets",
            "last free herders",
        ],
    ),
];

/// How many events of each mark a seed writes, and every event text.
fn tally(seed: u32) -> ([usize; 5], Vec<String>) {
    let mut sim = Sim::new(seed);
    let mut counts = [0; 5];
    let mut texts = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            for (i, (_, words)) in MARKS.iter().enumerate() {
                counts[i] += usize::from(words.iter().any(|w| text.contains(w)));
            }
            texts.push(text.to_owned());
        }
    }
    (counts, texts)
}

#[test]
fn herders_write_their_own_history() {
    let mut union_seen = 0;
    for seed in [42, 7, 99] {
        let (counts, texts) = tally(seed);
        println!(
            "seed {seed}: {:?}",
            MARKS.iter().map(|m| m.0).zip(counts).collect::<Vec<_>>()
        );
        assert!(counts[0] >= 3, "seed {seed}: only {} raids", counts[0]);
        assert!(counts[0] <= 150, "seed {seed}: {} raids", counts[0]);
        union_seen += counts[1];
        for text in &texts {
            assert!(text.chars().count() <= 120 && text.ends_with('.') && !text.contains("  "));
        }
    }
    assert!(union_seen >= 1, "no confederation in three worlds");
}

#[test]
fn the_same_seed_gives_the_same_nomads() {
    let (a, _) = tally(7);
    let (b, _) = tally(7);
    assert_eq!(a, b);
}
