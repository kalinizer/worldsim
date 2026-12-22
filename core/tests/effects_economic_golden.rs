//! Economic golden ages: years of peace, strong trade and wealth make a boom,
//! which lifts a realm and is announced when it begins and when it ends.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [42, 7, 99];
const START_WHY: &str = "long peace and strong trade";
const NATURAL_WHY: &str = "the boom ran its course";
const END_WHYS: [&str; 3] = [NATURAL_WHY, "war scattered its trade", "the realm fell"];
const ECONOMY: u64 = 8;
const WAR: u64 = 4;

struct Boom {
    start: i64,
    start_wealth: u64,
    why: Option<String>,
    end: Option<i64>,
    end_wealth: Option<u64>,
}

#[derive(Default)]
struct Run {
    civs: BTreeMap<u64, Value>,
    open: BTreeMap<u64, Boom>,
    done: Vec<(u64, Boom)>,
    last_start: BTreeMap<u64, i64>,
    starts: usize,
    ends: usize,
}

fn check_text(seed: u32, year: i64, text: &str) {
    let at = format!("seed {seed}, year {year}: {text}");
    assert!(text.chars().count() <= 120, "too long: {at}");
    assert!(text.ends_with('.'), "no full stop: {at}");
    assert_eq!(text.matches('*').count() % 2, 0, "odd names: {at}");
    assert!(!text.contains("**"), "double asterisk: {at}");
    assert!(!text.contains("  "), "double space: {at}");
    assert!(!text.contains('\u{2014}'), "em dash: {at}");
}

fn average_wealth(civs: &BTreeMap<u64, Value>) -> f64 {
    let wealths: Vec<f64> = civs
        .values()
        .filter(|civ| civ["endedYear"].is_null() && civ["stage"].as_u64().unwrap() > 0)
        .map(|civ| civ["wealth"].as_f64().unwrap())
        .collect();
    wealths.iter().sum::<f64>() / wealths.len().max(1) as f64
}

fn run(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut run = Run::default();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            run.civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        for event in changes["events"].as_array().unwrap() {
            let why = event["why"].as_str().unwrap_or("");
            let text = event["text"].as_str().unwrap();
            let id = event["civs"][0].as_u64().unwrap();
            if why == START_WHY {
                check_text(seed, year, text);
                assert_eq!(event["type"], ECONOMY, "{text}");
                assert_eq!(event["major"], true, "{text}");
                assert_eq!(event["civs"].as_array().unwrap().len(), 1, "{text}");
                assert!(
                    !run.open.contains_key(&id),
                    "seed {seed}: two golden ages at once for civ {id}"
                );
                if let Some(&before) = run.last_start.get(&id) {
                    assert!(
                        year - before >= 160,
                        "seed {seed}: civ {id} had two golden ages too close"
                    );
                }
                run.last_start.insert(id, year);
                let civ = &run.civs[&id];
                assert!(
                    civ["stage"].as_u64().unwrap() > 0,
                    "seed {seed}: a tribe had an economic golden age"
                );
                assert!(
                    civ["endedYear"].is_null(),
                    "seed {seed}: a dead realm had an economic golden age"
                );
                let wealth = civ["wealth"].as_u64().unwrap();
                let average = average_wealth(&run.civs);
                // The realm checked 1.15 times the average of the realms alive then.
                // This page average can also count realms born later in the year, so
                // allow a little slack.
                assert!(
                    wealth as f64 >= 0.9 * average,
                    "seed {seed}, year {year}: wealth {wealth} under average {average:.1}"
                );
                let detail: Value = serde_json::from_str(&sim.civ_detail_json(id as u16)).unwrap();
                let at_war = detail["relations"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .any(|relation| relation["status"] == WAR);
                assert!(
                    !at_war,
                    "seed {seed}, year {year}: a golden age began in a war"
                );
                run.open.insert(
                    id,
                    Boom {
                        start: year,
                        start_wealth: wealth,
                        why: None,
                        end: None,
                        end_wealth: None,
                    },
                );
                run.starts += 1;
            } else if END_WHYS.contains(&why) {
                check_text(seed, year, text);
                assert_eq!(event["type"], ECONOMY, "{text}");
                assert_eq!(event["major"], false, "{text}");
                let boom = run
                    .open
                    .remove(&id)
                    .unwrap_or_else(|| panic!("seed {seed}: an end without a start: {text}"));
                let end_wealth = run.civs[&id]["wealth"].as_u64().unwrap();
                run.done.push((
                    id,
                    Boom {
                        why: Some(why.to_owned()),
                        end: Some(year),
                        end_wealth: Some(end_wealth),
                        ..boom
                    },
                ));
                run.ends += 1;
            }
        }
    }
    run
}

#[test]
fn golden_ages_are_told_with_bounded_dates() {
    let (mut starts, mut natural, mut wars) = (0, 0, 0);
    for seed in SEEDS {
        let run = run(seed);
        println!(
            "seed {seed}: {} starts, {} ends, {} still open",
            run.starts,
            run.ends,
            run.open.len()
        );
        assert!(run.starts > 0, "seed {seed}: no economic golden age");
        for (id, boom) in &run.done {
            let end = boom.end.unwrap();
            assert!(end > boom.start, "seed {seed}: civ {id} ended at once");
            assert!(
                end - boom.start <= 80,
                "seed {seed}: civ {id} lasted {} years",
                end - boom.start
            );
            match boom.why.as_deref() {
                Some(NATURAL_WHY) => natural += 1,
                Some("war scattered its trade") => wars += 1,
                _ => {}
            }
            if boom.why.as_deref() == Some(NATURAL_WHY) {
                assert!(
                    end - boom.start >= 30,
                    "seed {seed}: civ {id} ended early without a reason"
                );
            }
        }
        starts += run.starts;
    }
    assert!(starts >= 6, "only {starts} economic golden ages");
    assert!(natural > 0, "no golden age ran its course");
    assert!(wars > 0, "no war ever ended a golden age");
}

#[test]
fn golden_years_grow_wealth() {
    let (mut counted, mut richer) = (0, 0);
    let mut growth = Vec::new();
    for seed in SEEDS {
        let run = run(seed);
        for (_id, boom) in &run.done {
            if boom.why.as_deref() != Some(NATURAL_WHY) {
                continue;
            }
            let end = boom.end_wealth.unwrap();
            if end >= 1_400 {
                // Wealth stops at 1,400, so a boom that reached it shows no growth.
                continue;
            }
            let (start, end) = (boom.start_wealth.max(1) as f64, end as f64);
            let years = (boom.end.unwrap() - boom.start) as f64;
            growth.push((end / start).ln() / years);
            counted += 1;
            richer += usize::from(boom.end_wealth.unwrap() > boom.start_wealth);
        }
    }
    let average = growth.iter().sum::<f64>() / growth.len().max(1) as f64;
    println!("{richer} of {counted} golden ages ended richer, mean growth {average:.4} a year");
    assert!(counted >= 6, "only {counted} full golden ages");
    assert!(
        richer * 4 >= counted * 3,
        "only {richer} of {counted} grew richer"
    );
    assert!(
        average > 0.004,
        "wealth grew only {average:.4} a year in golden ages"
    );
}

#[test]
fn same_seed_gives_the_same_golden_ages() {
    let once = |seed: u32| {
        let mut sim = Sim::new(seed);
        let mut texts = Vec::new();
        // The first golden age of seed 42 comes at year 754, 3,753 years in.
        for _ in 0..4_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                if event["why"].as_str() == Some(START_WHY) {
                    texts.push(event["text"].as_str().unwrap().to_owned());
                }
            }
        }
        (sim.state_hash(), texts)
    };
    let (hash, texts) = once(42);
    assert_eq!((hash, texts.clone()), once(42));
    assert!(!texts.is_empty(), "no golden age in 4,000 years");
}
