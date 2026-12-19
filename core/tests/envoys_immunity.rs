//! Diplomatic immunity: envoys travel safely in the ordinary course, and the rare breach
//! is sober, spaced out in time, and remembered in the world's state.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const WHY: &str = "the immunity of envoys was violated";

struct Report {
    years: Vec<i32>,
    texts: Vec<String>,
    hash: String,
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut report = Report {
        years: Vec::new(),
        texts: Vec::new(),
        hash: String::new(),
    };
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["why"].as_str() != Some(WHY) {
                continue;
            }
            assert_eq!(event["type"], 2, "an immunity incident is diplomacy");
            assert_eq!(
                event["major"], false,
                "an immunity incident is not world news"
            );
            let civs = event["civs"].as_array().unwrap();
            assert_eq!(civs.len(), 2, "both courts are named");
            assert_ne!(civs[0], civs[1], "a realm does not wrong itself");
            let text = event["text"].as_str().unwrap().to_owned();
            assert!(text.chars().count() <= 120, "too long: {text}");
            assert!(text.ends_with('.'), "no full stop: {text}");
            assert!(!text.contains("**") && !text.contains("  "), "{text}");
            assert!(!text.contains('\u{2014}'), "em dash: {text}");
            assert_eq!(text.matches('*').count() % 2, 0, "{text}");
            assert!(text.matches('*').count() >= 4, "names unmarked: {text}");
            report.years.push(event["year"].as_i64().unwrap() as i32);
            report.texts.push(text);
        }
    }
    report.hash = sim.state_hash();
    report
}

#[test]
fn breaches_of_immunity_are_rare_and_sober() {
    let mut total = 0;
    let mut all_texts = Vec::new();
    for seed in [42, 7, 99, 9_127, 1] {
        let report = run(seed);
        let count = report.texts.len();
        println!("seed {seed}: {count} immunity incidents");
        assert!(count <= 25, "seed {seed}: {count} incidents is not rare");
        assert!(
            report.years.windows(2).all(|pair| pair[1] - pair[0] >= 150),
            "seed {seed}: incidents came too close: {:?}",
            report.years
        );
        total += count;
        all_texts.extend(report.texts);
    }
    assert!(total > 0, "no world saw a breach of diplomatic immunity");
    assert!(
        all_texts
            .iter()
            .all(|text| text.contains("envoy") || text.contains("immunity")),
        "{all_texts:?}"
    );
}

#[test]
fn the_same_seed_breaches_immunity_the_same_way() {
    let a = run(42);
    let b = run(42);
    assert_eq!(a.years, b.years);
    assert_eq!(a.texts, b.texts);
    assert_eq!(a.hash, b.hash);
}
