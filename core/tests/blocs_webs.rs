//! Alliance webs widen small wars, and the members pulled in really fight.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [1, 2, 3];
const YEARS: u32 = 5_500;
/// A web should widen a few wars, not every one.
const MOST_PULLS: usize = 12;
/// Lines only `alliance_web` writes.
const MARKERS: [&str; 7] = [
    "honored its alliance",
    "answered the call of",
    "web of alliances",
    "drawn into the war between",
    "in its war against",
    "An old pact brought",
    "took up arms beside",
];

#[derive(Default)]
struct Report {
    pulled: usize,
}

fn run(seed: u32, print: bool) -> Report {
    let mut sim = Sim::new(seed);
    let mut report = Report::default();
    let mut blocs: BTreeMap<u64, Value> = BTreeMap::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for bloc in changes["blocs"].as_array().unwrap() {
            blocs.insert(bloc["id"].as_u64().unwrap(), bloc.clone());
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if !MARKERS.iter().any(|marker| text.contains(marker)) {
                continue;
            }
            report.pulled += 1;
            if print {
                println!("{year:5} {text}");
            }
            assert_eq!(event["type"], 0, "seed {seed}: not a war event: {text}");
            assert!(text.chars().count() <= 120, "seed {seed}: {text}");
            assert!(text.ends_with('.'), "seed {seed}: {text}");
            assert!(
                text.contains('*') && !text.contains("**"),
                "seed {seed}: {text}"
            );
            assert!(
                !text.contains("  ") && !text.contains('\u{2014}'),
                "seed {seed}: {text}"
            );
            let civs: Vec<u64> = event["civs"]
                .as_array()
                .unwrap()
                .iter()
                .map(|civ| civ.as_u64().unwrap())
                .collect();
            assert!(civs.len() >= 3, "seed {seed}: {text}");
            let (member, side, foe) = (civs[0], civs[1], civs[2]);
            assert!(member != side && member != foe, "seed {seed}: {text}");
            // It was called by a living alliance or coalition it shares with `side`.
            let together = blocs.values().any(|bloc| {
                let members = bloc["members"].as_array().unwrap();
                let holds = |civ| members.iter().any(|m| m.as_u64() == Some(civ));
                bloc["endedYear"].is_null()
                    && matches!(bloc["kind"].as_u64(), Some(0 | 1))
                    && holds(member)
                    && holds(side)
            });
            assert!(
                together,
                "seed {seed}, {year}: {text} without a shared bloc"
            );
            let detail: Value = serde_json::from_str(&sim.civ_detail_json(member as u16)).unwrap();
            let status_of = |other: u64| {
                detail["relations"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .find(|relation| relation["civ"].as_u64() == Some(other))
                    .map(|relation| relation["status"].as_u64().unwrap())
            };
            assert_eq!(
                status_of(foe),
                Some(4),
                "seed {seed}, {year}: {text} without a war"
            );
            assert_ne!(
                status_of(side),
                Some(4),
                "seed {seed}, {year}: {text} against its partner"
            );
        }
    }
    assert!(
        report.pulled <= MOST_PULLS,
        "seed {seed}: {} pulls is too many",
        report.pulled
    );
    report
}

#[test]
fn alliance_webs_widen_wars() {
    let mut total = 0;
    for seed in SEEDS {
        let report = run(seed, false);
        println!("seed {seed}: {} pulls into war", report.pulled);
        total += report.pulled;
    }
    assert!(total > 0, "no alliance ever pulled a realm into a war");
}

#[test]
#[ignore = "prints the alliance webs of one world"]
fn story() {
    let seed = std::env::var("SEED")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(1);
    let report = run(seed, true);
    println!("seed {seed}: {} pulls into war", report.pulled);
}
