//! Seed 42 for 500 years must give exactly the saved history.
//!
//! Run through `scripts/golden-run.sh`. Pass `--update` there to accept a change.

use std::{env, fs, path::Path};

use serde::Deserialize;
use serde_json::value::RawValue;
use world_sim_core::Sim;

const SEED: u32 = 42;
const YEARS: u32 = 500;

fn run() -> String {
    let mut sim = Sim::new(SEED);
    let mut lines = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        lines.extend(event_lines(&sim.take_changes_json()));
    }
    lines.push(format!(
        r#"{{"year":{},"stateHash":"{}"}}"#,
        sim.year(),
        sim.state_hash()
    ));
    lines.join("\n") + "\n"
}

/// One line per event, kept byte for byte as the core wrote it.
fn event_lines(changes_json: &str) -> Vec<String> {
    #[derive(Deserialize)]
    struct Events<'a> {
        #[serde(borrow)]
        events: Vec<&'a RawValue>,
    }
    let changes: Events = serde_json::from_str(changes_json).unwrap();
    changes
        .events
        .iter()
        .map(|event| event.get().to_owned())
        .collect()
}

#[test]
fn events_become_lines() {
    let json = r#"{"year":1,"civs":[],"settlements":[],"events":[{"id":1},{"id":2}]}"#;
    assert_eq!(event_lines(json), [r#"{"id":1}"#, r#"{"id":2}"#]);
}

#[test]
fn golden_run_matches() {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden/seed42-500y.jsonl");
    let actual = run();
    if env::var_os("UPDATE_GOLDEN").is_some() {
        fs::write(&path, &actual).unwrap();
        return;
    }
    let expected = fs::read_to_string(&path).expect("no golden file yet: run with --update");
    for (number, (want, got)) in expected.lines().zip(actual.lines()).enumerate() {
        assert_eq!(want, got, "golden run differs at line {}", number + 1);
    }
    assert_eq!(
        expected.lines().count(),
        actual.lines().count(),
        "golden run has a different length"
    );
}

/// 1166: more seeds than 42, each held to its state hash after a few centuries, so a change that only
/// shows on other maps is still caught.
const MORE: [(u32, u32); 3] = [(7, 300), (1234, 300), (31337, 200)];

#[test]
fn golden_more_seeds_match() {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/golden/more-seeds.txt");
    let actual: String = MORE
        .iter()
        .map(|&(seed, years)| {
            let mut sim = Sim::new(seed);
            for _ in 0..years {
                sim.tick();
                sim.take_changes_json();
            }
            format!("{seed} {years} {}\n", sim.state_hash())
        })
        .collect();
    if env::var_os("UPDATE_GOLDEN").is_some() {
        fs::write(&path, &actual).unwrap();
        return;
    }
    let expected = fs::read_to_string(&path).expect("no golden file yet: run with UPDATE_GOLDEN=1");
    assert_eq!(expected, actual, "another seed's history changed");
}
