//! Little ice ages: cold spells chill a latitude band for decades and say so.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 3_000;
const SEEDS: [u32; 3] = [42, 7, 99];

#[derive(Debug, PartialEq, Eq)]
struct Mark {
    year: i64,
    begin: bool,
    civ: u64,
    region: u64,
    text: String,
    why: String,
}

fn cold_marks(seed: u32) -> Vec<Mark> {
    let mut sim = Sim::new(seed);
    let mut marks = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let why = event.get("why").and_then(Value::as_str).unwrap_or_default();
            let begin = why.starts_with("a cold spell");
            if !begin && !why.starts_with("the cold spell") {
                continue;
            }
            marks.push(Mark {
                year: event["year"].as_i64().unwrap(),
                begin,
                civ: event["civs"][0].as_u64().unwrap(),
                region: event["region"].as_u64().unwrap(),
                text: event["text"].as_str().unwrap().to_owned(),
                why: why.to_owned(),
            });
        }
    }
    marks
}

#[test]
fn little_ice_ages_begin_and_end_in_the_log() {
    let mut total = 0;
    for seed in SEEDS {
        let marks = cold_marks(seed);
        let mut begin: Option<i64> = None;
        let mut pairs = 0;
        for mark in &marks {
            assert!(
                mark.text.chars().count() <= 120,
                "seed {seed}: {}",
                mark.text
            );
            assert!(mark.text.ends_with('.'), "seed {seed}: {}", mark.text);
            assert!(
                !mark.text.contains("**") && !mark.text.contains("  "),
                "seed {seed}: {}",
                mark.text
            );
            assert!(
                !mark.text.contains('\u{2014}'),
                "seed {seed}: {}",
                mark.text
            );
            assert!(mark.text.contains('*'), "seed {seed}: {}", mark.text);
            assert!(
                mark.why.chars().count() <= 60 && !mark.why.contains("  "),
                "seed {seed}: {}",
                mark.why
            );
            assert!(
                mark.why.chars().next().unwrap().is_lowercase() && !mark.why.ends_with('.'),
                "seed {seed}: {}",
                mark.why
            );
            assert!(mark.civ > 0 && mark.region > 0, "seed {seed}: bad target");
            if mark.begin {
                assert!(
                    begin.is_none(),
                    "seed {seed}: a cold spell began in {} while one was open",
                    mark.year
                );
                begin = Some(mark.year);
            } else {
                let start = begin.take().expect("cold spell ended without a beginning");
                let length = mark.year - start;
                assert!(
                    (20..=45).contains(&length),
                    "seed {seed}: cold spell lasted {length} years"
                );
                pairs += 1;
            }
        }
        // A spell may still be under way when the run stops.
        assert!(
            pairs >= 1,
            "seed {seed}: no complete cold spell in {YEARS} years"
        );
        total += pairs;
    }
    assert!(total >= 3, "too few cold spells across seeds: {total}");
}

#[test]
fn the_same_seed_gives_the_same_cold_spells() {
    let a = cold_marks(42);
    let b = cold_marks(42);
    assert!(!a.is_empty());
    assert_eq!(a, b);
}
