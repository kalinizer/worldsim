//! Faiths may hold a food taboo, and it is told in the chronicle.

use serde_json::Value;
use world_sim_core::{Sim, contract::event::RELIGION};

const RULES: [&str; 4] = [
    "eat no pork",
    "drink no wine",
    "eat no flesh on holy days",
    "fast from dawn to dusk",
];

fn taboo_rule(text: &str) -> Option<&'static str> {
    RULES.iter().copied().find(|rule| text.contains(rule))
}

#[test]
fn faiths_log_food_taboos() {
    let mut total = 0;
    let mut kinds = [0usize; 4];
    for seed in [42, 7, 2024] {
        let mut sim = Sim::new(seed);
        let mut seen = 0;
        for _ in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                if event["type"] != RELIGION {
                    continue;
                }
                let text = event["text"].as_str().unwrap();
                let Some(rule) = taboo_rule(text) else {
                    continue;
                };
                assert!(text.chars().count() <= 120, "{text}");
                assert!(text.ends_with('.'), "{text}");
                assert!(text.contains('*'), "{text}");
                assert!(!text.contains("**"), "{text}");
                assert!(!text.contains("  "), "{text}");
                assert!(!text.contains('\u{2014}'), "{text}");
                assert!(!event["civs"].as_array().unwrap().is_empty(), "{text}");
                kinds[RULES.iter().position(|&r| r == rule).unwrap()] += 1;
                seen += 1;
            }
        }
        eprintln!("seed {seed}: {seen} taboo events");
        total += seen;
    }
    eprintln!("taboo events by rule: {kinds:?}");
    assert!(total >= 1, "no food taboo was ever told");
}

#[test]
fn taboos_are_deterministic() {
    let mut a = Sim::new(42);
    let mut b = Sim::new(42);
    for year in 1..=3_000 {
        a.tick();
        b.tick();
        assert_eq!(
            a.state_hash(),
            b.state_hash(),
            "hash differs in year {year}"
        );
        assert_eq!(
            a.take_changes_json(),
            b.take_changes_json(),
            "changes differ in year {year}"
        );
    }
}
