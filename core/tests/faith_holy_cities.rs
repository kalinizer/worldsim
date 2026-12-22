//! Holy cities draw pilgrims, and are fought over.
//!
//! A faith's holy city is where it was born or where its great prophet taught.
//! Pilgrims walk to it along the trade routes, it enriches the realm that keeps
//! it, it draws converts, and another faith that takes it is a cause of war.

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [42, 7, 2024];
const YEARS: u32 = 5_500;
const RELIGION: u64 = 5;
/// The most pilgrim stories the faith system will tell in one world.
const MOST_PILGRIM_TALES: usize = 90;

#[derive(Default)]
struct Report {
    made_holy: usize,
    pilgrims: usize,
    captures: usize,
    first_holy: Option<i32>,
    first_pilgrim: Option<i32>,
    first_capture: Option<i32>,
    regions: Vec<u64>,
}

/// Whether a line is one of ours, and which kind.
fn classify(text: &str) -> Option<u8> {
    if text.contains("ilgrim") {
        return Some(1);
    }
    let holy =
        text.contains("holy city") || text.contains("holiest city") || text.contains("holy seat");
    if !holy {
        return None;
    }
    let taken = text.contains("was taken") || text.contains(" lost ") || text.contains("entered");
    Some(if taken { 2 } else { 0 })
}

fn check_event(seed: u32, event: &Value, kind: u8, report: &mut Report) {
    let year = event["year"].as_i64().unwrap() as i32;
    let text = event["text"].as_str().unwrap();
    let at = format!("seed {seed}, year {year}: {text}");
    assert!(text.chars().count() <= 120, "{at}");
    assert!(text.ends_with('.'), "{at}");
    assert!(text.contains('*'), "{at}");
    assert_eq!(text.matches('*').count() % 2, 0, "{at}");
    assert!(!text.contains("**"), "{at}");
    assert!(!text.contains("  "), "{at}");
    assert!(!text.contains('\u{2014}'), "{at}");
    assert!(!event["civs"].as_array().unwrap().is_empty(), "{at}");
    let region = event["region"].as_u64().unwrap();
    assert_ne!(region, 0, "{at}");
    report.regions.push(region);
    match kind {
        1 => {
            report.pilgrims += 1;
            report.first_pilgrim.get_or_insert(year);
            // Pilgrims go to a holy city, named in the line.
            assert!(
                text.contains("holy city") || text.contains("holiest city"),
                "{at}"
            );
        }
        2 => {
            report.captures += 1;
            report.first_capture.get_or_insert(year);
        }
        _ => {
            report.made_holy += 1;
            report.first_holy.get_or_insert(year);
        }
    }
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut report = Report::default();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["type"].as_u64() != Some(RELIGION) {
                continue;
            }
            let text = event["text"].as_str().unwrap();
            if let Some(kind) = classify(text) {
                check_event(seed, event, kind, &mut report);
            }
        }
    }
    report
}

#[test]
fn holy_cities_draw_pilgrims_and_wars() {
    let mut totals = Report::default();
    for seed in SEEDS {
        let report = run(seed);
        eprintln!(
            "seed {seed}: {} made holy, {} pilgrim tales, {} captures, first holy {}",
            report.made_holy,
            report.pilgrims,
            report.captures,
            report.first_holy.unwrap_or(0)
        );
        assert!(report.made_holy > 0, "seed {seed}: no holy city");
        assert!(report.pilgrims > 0, "seed {seed}: no pilgrims");
        assert!(
            report.pilgrims <= MOST_PILGRIM_TALES,
            "seed {seed}: too many pilgrim tales"
        );
        let holy = report.first_holy.expect("a holy city was made");
        assert!(
            Some(holy) < report.first_pilgrim,
            "seed {seed}: pilgrims before a holy city"
        );
        if let Some(capture) = report.first_capture {
            assert!(
                holy < capture,
                "seed {seed}: a holy city taken before one was made"
            );
        }
        totals.made_holy += report.made_holy;
        totals.pilgrims += report.pilgrims;
        totals.captures += report.captures;
    }
    assert!(totals.made_holy >= 10, "too few holy cities");
    assert!(totals.pilgrims >= 30, "too few pilgrim tales");
    assert!(totals.captures >= 1, "no holy city was ever fought over");
}

#[test]
fn holy_cities_keep_the_same_history() {
    let (mut a, mut b) = (Sim::new(42), Sim::new(42));
    for year in 1..=1_000 {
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
