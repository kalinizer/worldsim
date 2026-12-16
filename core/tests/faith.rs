//! Religions: every region has a living faith, faiths spread, split and end cleanly.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [42, 7, 2024];
const YEARS: u32 = 5_000;

#[derive(Default)]
struct Report {
    organized_by_1000: usize,
    sects_by_2000: usize,
    holy_wars: usize,
    worst_run: u32,
    ended: usize,
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut faiths: BTreeMap<u64, Value> = BTreeMap::new();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut report = Report::default();
    let mut run = BTreeMap::<u64, u32>::new();
    for _ in 0..=YEARS {
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for faith in changes["faiths"].as_array().unwrap() {
            assert!(faith["creed"].as_str().unwrap().chars().count() <= 70);
            faiths.insert(faith["id"].as_u64().unwrap(), faith.clone());
        }
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        let ended = |id: u64| id == 0 || !faiths[&id]["endedYear"].is_null();
        let at = format!("seed {seed}, year {year}");
        let regions = sim.owners().len();
        let mut counts = BTreeMap::<u64, u32>::new();
        for region in 1..regions {
            let faith = u64::from(sim.land(region).0);
            assert!(!ended(faith), "{at}: region {region} has no living faith");
            *counts.entry(faith).or_default() += 1;
        }
        for civ in civs.values().filter(|c| c["endedYear"].is_null()) {
            let faith = civ["faith"].as_u64().unwrap();
            assert!(
                faith == 0 || !ended(faith),
                "{at}: a civ keeps a dead faith"
            );
        }
        for (&id, count) in &counts {
            if u64::from(*count) * 100 > (regions as u64 - 1) * 85 {
                let years = run.entry(id).or_default();
                *years += 1;
                report.worst_run = report.worst_run.max(*years);
            } else {
                run.remove(&id);
            }
        }
        for faith in faiths.values().filter(|f| !f["endedYear"].is_null()) {
            assert!(!counts.contains_key(&faith["id"].as_u64().unwrap()), "{at}");
        }
        if year == 1000 {
            report.organized_by_1000 = faiths.values().filter(|f| f["kind"] == 1).count();
        }
        if year == 2000 {
            report.sects_by_2000 = faiths.values().filter(|f| f["kind"] == 2).count();
        }
        for event in changes["events"].as_array().unwrap() {
            if event["type"] == 5
                && [" holy war ", " holy cause "]
                    .iter()
                    .any(|word| event["text"].as_str().unwrap().contains(word))
            {
                report.holy_wars += 1;
            }
        }
        sim.tick();
    }
    report.ended = faiths
        .values()
        .filter(|f| !f["endedYear"].is_null())
        .count();
    report
}

#[test]
fn faiths_hold_together_over_three_worlds() {
    for seed in SEEDS {
        let report = run(seed);
        eprintln!(
            "seed {seed}: organized {}, sects {}, holy {}, longest crowd {}, ended {}",
            report.organized_by_1000,
            report.sects_by_2000,
            report.holy_wars,
            report.worst_run,
            report.ended
        );
        assert!(report.organized_by_1000 >= 2, "seed {seed}");
        assert!(report.sects_by_2000 >= 1, "seed {seed}");
        assert!(report.worst_run <= 500, "seed {seed}");
        assert!(report.holy_wars <= 8, "seed {seed}");
    }
}
