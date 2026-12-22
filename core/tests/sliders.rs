//! 1090, 1091, 1093: world sliders for disasters, plagues and discovery. Defaults leave history as
//! it was; moved sliders change it the way they say.

use world_sim_core::Sim;

fn run(settings: &str, years: u32) -> (usize, usize, String, f64) {
    let mut sim = Sim::with_settings(42, settings);
    let (mut disasters, mut plague_lines, mut top) = (0, 0, 0.0f64);
    for _ in 0..years {
        sim.tick();
        let changes: serde_json::Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            top = top.max(civ["age"].as_f64().unwrap_or(0.0));
        }
        for e in changes["events"].as_array().unwrap() {
            if e["type"] == 6 {
                disasters += 1;
                let text = e["text"].as_str().unwrap_or("").to_lowercase();
                if text.contains("plague") || text.contains("sick") || text.contains("fever") {
                    plague_lines += 1;
                }
            }
        }
    }
    (disasters, plague_lines, sim.state_hash(), top)
}

#[test]
fn defaults_change_nothing() {
    let plain = run("{}", 300);
    let ones = run(
        r#"{"disasters":1,"plagues":1,"discovery":1,"tribes":34}"#,
        300,
    );
    assert_eq!(
        plain.2, ones.2,
        "sliders left at 1 must not change the history"
    );
}

#[test]
fn more_disasters_strike_more_often() {
    let calm = run(r#"{"disasters":0.25}"#, 1_500);
    let wild = run(r#"{"disasters":3}"#, 1_500);
    eprintln!("disaster lines: calm {} wild {}", calm.0, wild.0);
    assert!(
        wild.0 > calm.0,
        "{} disaster lines at 3x, {} at a quarter",
        wild.0,
        calm.0
    );
}

#[test]
fn faster_discovery_learns_more() {
    let slow = run(r#"{"discovery":0.5}"#, 1_500);
    let fast = run(r#"{"discovery":2}"#, 1_500);
    eprintln!("furthest age: slow {} fast {}", slow.3, fast.3);
    assert!(
        fast.3 > slow.3,
        "furthest age {} at 2x, {} at half",
        fast.3,
        slow.3
    );
}

#[test]
fn tribe_count_sets_the_first_peoples() {
    let count = |settings: &str| {
        let mut sim = Sim::with_settings(42, settings);
        let changes: serde_json::Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        changes["civs"].as_array().unwrap().len()
    };
    let (few, usual, many) = (
        count(r#"{"tribes":10}"#),
        count("{}"),
        count(r#"{"tribes":60}"#),
    );
    eprintln!("first civs: few {few} usual {usual} many {many}");
    assert!(few < usual && usual < many, "{few} {usual} {many}");
}
