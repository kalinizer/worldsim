//! Regional good-year streaks, their stories and their mild lift on realms.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [42, 7, 99];
const WHY: &str = "a long run of good years";

struct Run {
    told: usize,
    longest: usize,
    golden_seen: bool,
}

fn check_text(text: &str) {
    assert!(text.chars().count() <= 120, "too long: {text}");
    assert!(text.ends_with('.'), "no stop: {text}");
    assert!(!text.contains("**") && !text.contains("  "), "{text}");
    assert!(!text.contains('\u{2014}'), "em dash: {text}");
    assert!(text.to_ascii_lowercase().contains("good years"), "{text}");
    let stars = text.matches('*').count();
    assert!(stars >= 4 && stars.is_multiple_of(2), "names: {text}");
}

fn run(seed: u32, years: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut run = Run {
        told: 0,
        longest: 0,
        golden_seen: false,
    };
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            run.longest = run.longest.max(text.chars().count());
            assert!(!text.contains("**") && !text.contains("  "), "{text}");
            assert!(!text.contains('\u{2014}'), "{text}");
            if event["why"].as_str() == Some(WHY) {
                run.told += 1;
                assert_eq!(event["type"], 8, "{text}");
                assert!(event["major"] != true, "{text}");
                assert!(!event["civs"].as_array().unwrap().is_empty(), "{text}");
                assert!(event["region"].as_u64().unwrap() > 0, "{text}");
                check_text(text);
            }
        }
        for civ in changes["civs"].as_array().unwrap() {
            run.golden_seen |= civ["golden"] == true;
        }
    }
    run
}

#[test]
fn good_years_are_told_modestly_and_read_well() {
    let mut total = 0;
    let mut golden = 0;
    for seed in SEEDS {
        let run = run(seed, YEARS);
        println!("seed {seed}: {} good-year stories", run.told);
        assert!(run.told > 0, "seed {seed}: no good-year stories");
        assert!(
            run.told < 400,
            "seed {seed}: {} stories is too many",
            run.told
        );
        assert!(run.longest <= 120);
        total += run.told;
        golden += usize::from(run.golden_seen);
    }
    assert!(
        total >= 3,
        "only {total} good-year stories across three seeds"
    );
    assert!(golden > 0, "no golden age appeared in any seed");
}

#[test]
fn same_seed_gives_same_good_years_and_hash() {
    let once = |seed: u32| {
        let mut sim = Sim::new(seed);
        let mut told = Vec::new();
        for _ in 0..1_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                if event["why"].as_str() == Some(WHY) {
                    told.push(event["text"].as_str().unwrap().to_owned());
                }
            }
        }
        (sim.state_hash(), told)
    };
    assert_eq!(once(5), once(5));
}
