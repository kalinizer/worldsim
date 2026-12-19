//! Idea 542: planted campaign spies may change sides, leaking plans or wrecking stores.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;

struct Report {
    texts: Vec<String>,
    leaks: usize,
    sabotage: usize,
    hash: String,
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut report = Report {
        texts: Vec::new(),
        leaks: 0,
        sabotage: 0,
        hash: String::new(),
    };
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let why = event["why"].as_str().unwrap_or("");
            if !why.starts_with("a spy changed sides") {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            assert!(
                event["major"] == false,
                "double agents should stay quiet: {text}"
            );
            assert!(
                event["civs"].as_array().unwrap().len() >= 2,
                "both sides should be named: {text}"
            );
            if why.contains("leaked") {
                report.leaks += 1;
            } else {
                report.sabotage += 1;
            }
            report.texts.push(text.to_owned());
        }
    }
    report.hash = sim.state_hash();
    report
}

#[test]
fn planted_spies_change_sides_and_act_soberly() {
    let mut total = 0;
    let mut leaks = 0;
    let mut sabotage = 0;
    for seed in [42, 7, 99] {
        let report = run(seed);
        println!(
            "seed {seed}: {} double agents ({} leaks, {} sabotage)",
            report.texts.len(),
            report.leaks,
            report.sabotage
        );
        total += report.texts.len();
        leaks += report.leaks;
        sabotage += report.sabotage;
        for text in &report.texts {
            assert!(text.chars().count() <= 120, "too long: {text}");
            assert!(text.ends_with('.'), "no full stop: {text}");
            assert!(text.matches('*').count() >= 2, "no name: {text}");
            assert!(text.matches('*').count() % 2 == 0, "uneven names: {text}");
            assert!(!text.contains("**") && !text.contains("  "), "{text}");
            assert!(!text.contains('\u{2014}'), "{text}");
        }
    }
    assert!(total > 0, "no spy changed sides in three worlds");
    assert!(leaks > 0, "no spy leaked secrets");
    assert!(sabotage > 0, "no spy spoiled stores");
}

#[test]
fn the_same_seed_turns_the_same_spies() {
    let a = run(7);
    let b = run(7);
    assert_eq!(a.hash, b.hash);
    assert_eq!(a.texts, b.texts);
}
