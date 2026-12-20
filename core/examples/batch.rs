//! Runs many worlds to the year 2,500 CE and checks the history targets in docs/build-plan.md.
//!
//! cargo run --release --manifest-path core/Cargo.toml --example batch -- [seeds] [first seed]
//!
//! With DASHBOARD=out.html it also writes a tuning dashboard (1225): one page of charts, live
//! realms over time for every seed, the share of seeds that meet each target, when each age was
//! first reached against its target window, and the cost of a tick. Plain SVG, no dependencies.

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
    /// Living realms once per decade, for the dashboard.
    realms_by_decade: Vec<usize>,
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
        if sim.year().rem_euclid(10) == 0 {
            result.realms_by_decade.push(realms.len());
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
    let mut runs: Vec<(u32, Run)> = Vec::new();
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
        runs.push((seed, r));
    }
    println!("\nSeeds that meet each target. At least 90% is needed.");
    let mut passed = !too_many;
    for (&name, &missed) in &missed_by {
        let share = f64::from(count - missed) / f64::from(count) * 100.0;
        passed &= share >= 90.0;
        println!(
            "  {name:<15} {share:5.1}%{}",
            if share >= 90.0 { "" } else { "  TOO LOW" }
        );
    }
    if let Ok(path) = env::var("DASHBOARD") {
        let shares: Vec<(String, f64)> = missed_by
            .iter()
            .map(|(name, missed)| {
                (
                    name.to_string(),
                    f64::from(count - missed) / f64::from(count),
                )
            })
            .collect();
        std::fs::write(&path, dashboard(&runs, &shares))
            .expect("the dashboard file can be written");
        println!("\nDashboard written to {path}");
    }
    if passed {
        ExitCode::SUCCESS
    } else {
        ExitCode::FAILURE
    }
}

// ---- 1225: the tuning dashboard ----

const INK: &str = "#f3eee4";
const MUTED: &str = "#7d776c";
const BRASS: &str = "#d4a85a";
const WAR: &str = "#d2573f";
const ALLIED: &str = "#5fae7b";
const SURFACE: &str = "#1b1a17";

/// One self-contained HTML page with SVG charts. Colors come from docs/art-direction.md.
fn dashboard(runs: &[(u32, Run)], shares: &[(String, f64)]) -> String {
    let mut out = String::new();
    out.push_str(&format!(
        "<!doctype html><meta charset=utf-8><title>Tuning dashboard</title><body style=\"background:{SURFACE};color:{INK};font:14px system-ui;margin:24px\">"
    ));
    out.push_str(&format!(
        "<h1>Tuning dashboard: {} seeds, {} years each</h1>",
        runs.len(),
        YEARS
    ));
    // Targets met.
    out.push_str("<h2>Seeds that meet each target</h2>");
    let width = 640.0;
    let mut svg = format!(
        "<svg width={width} height={} role=img aria-label=\"Targets met\">",
        shares.len() * 22 + 10
    );
    for (i, (name, share)) in shares.iter().enumerate() {
        let y = i as f64 * 22.0 + 4.0;
        let color = if *share >= 0.9 { ALLIED } else { WAR };
        svg.push_str(&format!(
            "<text x=0 y={} fill={INK} font-size=12>{name}</text><rect x=140 y={y} width={:.1} height=14 fill={color}/><text x={:.1} y={} fill={INK} font-size=12>{:.0}%</text>",
            y + 11.0,
            share * 400.0,
            150.0 + share * 400.0,
            y + 11.0,
            share * 100.0
        ));
    }
    svg.push_str(&format!(
        "<line x1=500 x2=500 y1=0 y2={} stroke={MUTED} stroke-dasharray=3/></svg>",
        shares.len() * 22 + 10
    ));
    out.push_str(&svg);
    // First year of each age against its window.
    out.push_str("<h2>First year each age was reached (bands: target windows)</h2>");
    let (from, to) = (-3_000.0, 2_500.0);
    let x = |year: f64| 140.0 + (year - from) / (to - from) * 480.0;
    let mut svg = format!(
        "<svg width={width} height={} role=img aria-label=\"Ages\">",
        AGES.len() * 26 + 10
    );
    for (i, (name, low, high)) in AGES.iter().enumerate() {
        let y = i as f64 * 26.0 + 6.0;
        svg.push_str(&format!(
            "<text x=0 y={} fill={INK} font-size=12>{name}</text><rect x={:.1} y={y} width={:.1} height=16 fill={MUTED} opacity=.45/>",
            y + 12.0,
            x(f64::from(*low)),
            x(f64::from(*high)) - x(f64::from(*low))
        ));
        for (_, run) in runs {
            if let Some(year) = run.first[i] {
                svg.push_str(&format!(
                    "<circle cx={:.1} cy={} r=3 fill={BRASS} opacity=.8/>",
                    x(f64::from(year)),
                    y + 8.0
                ));
            }
        }
    }
    svg.push_str("</svg>");
    out.push_str(&svg);
    // Live realms over time, one line per seed.
    out.push_str("<h2>Living realms over time, one line per seed</h2>");
    let most = runs
        .iter()
        .flat_map(|(_, r)| r.realms_by_decade.iter())
        .copied()
        .max()
        .unwrap_or(1)
        .max(1) as f64;
    let mut svg = format!(
        "<svg width={width} height=220 role=img aria-label=\"Realms over time\"><line x1=40 x2=620 y1=200 y2=200 stroke={MUTED}/>"
    );
    for (_, run) in runs {
        let points: Vec<String> = run
            .realms_by_decade
            .iter()
            .enumerate()
            .map(|(i, &n)| {
                format!(
                    "{:.1},{:.1}",
                    40.0 + i as f64 / run.realms_by_decade.len().max(1) as f64 * 580.0,
                    200.0 - n as f64 / most * 190.0
                )
            })
            .collect();
        svg.push_str(&format!(
            "<polyline points=\"{}\" fill=none stroke={BRASS} stroke-width=1 opacity=.5/>",
            points.join(" ")
        ));
    }
    svg.push_str(&format!("<text x=0 y=14 fill={MUTED} font-size=11>{most}</text><text x=0 y=200 fill={MUTED} font-size=11>0</text></svg>"));
    out.push_str(&svg);
    // Cost of a tick.
    out.push_str("<h2>Milliseconds per tick (average and worst)</h2><table style=\"border-collapse:collapse\">");
    out.push_str("<tr><th align=left>seed</th><th>avg</th><th>max</th><th>events/yr</th><th>empires</th></tr>");
    for (seed, run) in runs {
        out.push_str(&format!(
            "<tr><td>{seed}</td><td>{:.2}</td><td>{:.1}</td><td>{:.2}</td><td>{}</td></tr>",
            run.average_ms,
            run.slowest_ms,
            run.events as f64 / f64::from(YEARS),
            run.empires
        ));
    }
    out.push_str("</table></body>");
    out
}
