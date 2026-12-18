//! Runs many worlds to the year 2,500 CE and checks the history targets in docs/build-plan.md.
//!
//! cargo run --release --manifest-path core/Cargo.toml --example batch -- [seeds] [first seed]

use std::{collections::BTreeMap, env, process::ExitCode, time::Instant};

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: i32 = 5_500;
/// Name, earliest and latest year the first civ should enter each age.
const AGES: [(&str, i32, i32); 7] = [
    ("first ancient", -2_499, -1_199),
    ("first medieval", 200, 1_000),
    ("first sail", 1_250, 1_700),
    ("first industrial", 1_600, 1_950),
    ("first modern", 1_750, 2_050),
    ("first information", 1_850, 2_150),
    ("first space", 1_900, 2_250),
];

#[derive(Default)]
struct Run {
    live: Vec<usize>,
    first: [Option<i32>; 7],
    tribal_at_medieval: usize,
    ended: usize,
    longest_hold: i32,
    events: usize,
    major: usize,
    by_type: [usize; 11],
    mixed_ages: i32,
    people: f64,
    owned: f64,
    slowest_ms: f64,
    average_ms: f64,
    crowding: f64,
    empires: usize,
    largest: f64,
}

fn run(seed: u32) -> Run {
    let mut sim = Sim::with_settings(seed, &env::var("SETTINGS").unwrap_or_default());
    let mut result = Run::default();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut empires = std::collections::BTreeSet::new();
    let (mut hold, mut holder, mut busy) = (0, 0, 0.0);
    let land: f64 = (1..sim.owners().len())
        .map(|r| f64::from(sim.area(r)))
        .sum();
    for _ in 0..YEARS {
        let start = Instant::now();
        sim.tick();
        let ms = start.elapsed().as_secs_f64() * 1_000.0;
        busy += ms;
        result.slowest_ms = result.slowest_ms.max(ms);

        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            result.events += 1;
            result.major += usize::from(event["major"] == true);
            result.by_type[event["type"].as_u64().unwrap() as usize] += 1;
        }
        for civ in changes["civs"].as_array().unwrap() {
            let id = civ["id"].as_u64().unwrap();
            let was_realm = civs.get(&id).is_some_and(|old| old["stage"] != 0);
            if civ["stage"] == 3 {
                empires.insert(id);
            }
            if civ["endedYear"].is_null() {
                civs.insert(id, civ.clone());
            } else {
                result.ended += usize::from(was_realm);
                civs.remove(&id);
            }
        }
        let realms: Vec<&Value> = civs.values().filter(|civ| civ["stage"] != 0).collect();
        let ages: Vec<u64> = realms
            .iter()
            .map(|civ| civ["age"].as_u64().unwrap())
            .collect();
        for (age, first) in (1u64..).zip(result.first.iter_mut()) {
            if first.is_none() && ages.contains(&age) {
                *first = Some(sim.year());
                if age == 2 {
                    result.tribal_at_medieval = ages.iter().filter(|&&a| a == 0).count();
                }
            }
        }
        let distinct = (0..8).filter(|age| ages.contains(age)).count();
        result.mixed_ages += i32::from(distinct >= 2);
        if sim.year() >= -1_499 {
            result.live.push(realms.len());
        }

        let mut area: BTreeMap<u16, f64> = BTreeMap::new();
        for (region, &owner) in sim.owners().iter().enumerate().skip(1) {
            if owner != 0 {
                *area.entry(owner).or_default() += f64::from(sim.area(region));
            }
        }
        let top = area.iter().fold(
            (0, 0.0),
            |best, (&id, &size)| if size > best.1 { (id, size) } else { best },
        );
        result.largest = result.largest.max(top.1 / land);
        if top.1 / land > 0.7 && top.0 == holder {
            hold += 1;
        } else {
            hold = 0;
        }
        holder = top.0;
        result.longest_hold = result.longest_hold.max(hold);
    }
    result.average_ms = busy / f64::from(YEARS);
    result.people = sim.populations().iter().map(|&p| f64::from(p)).sum();
    result.owned = (1..sim.owners().len())
        .filter(|&r| sim.owners()[r] != 0)
        .map(|r| f64::from(sim.area(r)))
        .sum::<f64>()
        / land;
    result.crowding = density(&sim, 10.0..999.0) / density(&sim, 0.0..3.0).max(0.001);
    result.empires = empires.len();
    result
}

/// People per cell on land within a fertility range.
fn density(sim: &Sim, range: std::ops::Range<f64>) -> f64 {
    let (mut people, mut area) = (0.0, 0.0);
    for region in 1..sim.owners().len() {
        if range.contains(&sim.fertility(region)) {
            people += f64::from(sim.populations()[region]);
            area += f64::from(sim.area(region));
        }
    }
    people / f64::max(area, 1.0)
}

fn main() -> ExitCode {
    let mut args = env::args()
        .skip(1)
        .map(|arg| arg.parse::<u32>().expect("a number"));
    let count = args.next().unwrap_or(20);
    let first = args.next().unwrap_or(1);
    let mut missed_by: BTreeMap<&str, u32> = BTreeMap::new();
    let mut too_many = false;
    println!(
        "seed  live(min-max)  first year of each age                    tribal  ended  >70%  events/yr  major/yr  events by type                                 mixed  people  owned  top  emp  crowd  ms(avg/max)"
    );
    for seed in first..first + count {
        let r = run(seed);
        let (low, high) = (*r.live.iter().min().unwrap(), *r.live.iter().max().unwrap());
        let rate = r.events as f64 / f64::from(YEARS);
        let first_years = r.first.map(|year| year.unwrap_or(9_999));
        let mut checks = vec![
            ("live civs", low >= 4 && high <= 24),
            ("still tribal", r.tribal_at_medieval >= 1),
            ("ended", r.ended >= 8),
            ("dominance", r.longest_hold <= 300),
            ("events", (0.3..=1.6).contains(&rate)),
            ("mixed ages", r.mixed_ages >= 1_000),
            ("crowding", r.crowding > 3.0),
        ];
        checks.extend(
            AGES.iter()
                .zip(first_years)
                .map(|(age, year)| (age.0, (age.1..=age.2).contains(&year))),
        );
        let missed: Vec<&str> = checks.iter().filter(|c| !c.1).map(|c| c.0).collect();
        too_many |= high > 24;
        for (name, met) in checks {
            *missed_by.entry(name).or_default() += u32::from(!met);
        }
        println!(
            "{seed:4}  {low:5}-{high:<7}  {:<40}  {:6}  {:5}  {:4}  {rate:9.2}  {:8.2}  {:<45}  {:5}  {:6.1}M  {:4.0}%  {:2.0}%  {:3}  {:5.0}  {:.2}/{:.1}  {}",
            first_years.map(|year| year.to_string()).join(" "),
            r.tribal_at_medieval,
            r.ended,
            r.longest_hold,
            r.major as f64 / f64::from(YEARS),
            r.by_type.map(|n| n.to_string()).join("/"),
            r.mixed_ages,
            r.people / 1e6,
            r.owned * 100.0,
            r.largest * 100.0,
            r.empires,
            r.crowding,
            r.average_ms,
            r.slowest_ms,
            if missed.is_empty() {
                "ok".to_owned()
            } else {
                format!("MISSED {}", missed.join(", "))
            },
        );
    }
    println!("\nSeeds that meet each target. At least 90% is needed.");
    let mut passed = !too_many;
    for (name, missed) in missed_by {
        let share = f64::from(count - missed) / f64::from(count) * 100.0;
        passed &= share >= 90.0;
        println!(
            "  {name:<15} {share:5.1}%{}",
            if share >= 90.0 { "" } else { "  TOO LOW" }
        );
    }
    if passed {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}
