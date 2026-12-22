//! Wealth, development, smog and crashes over three worlds.

use serde_json::Value;
use world_sim_core::Sim;

const SMOG: u8 = 16;

struct Report {
    economy_events: usize,
    crashes: usize,
    first_industrial: Option<i32>,
    first_smog: Option<i32>,
    smog_at_end: usize,
    land: usize,
    early_average: f64,
    late_top: Vec<u8>,
    richest_ratio: f64,
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let regions = sim.owners().len();
    let land = regions - 1;
    let mut report = Report {
        economy_events: 0,
        crashes: 0,
        first_industrial: None,
        first_smog: None,
        smog_at_end: 0,
        land,
        early_average: 0.0,
        late_top: Vec::new(),
        richest_ratio: 0.0,
    };
    let mut wealth = std::collections::BTreeMap::new();
    for _ in 0..5_500 {
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["type"] == 8 {
                report.economy_events += 1;
                if event["text"].as_str().unwrap().contains("crash") {
                    report.crashes += 1;
                }
            }
        }
        for civ in changes["civs"].as_array().unwrap() {
            let w = civ["wealth"].as_u64().unwrap();
            assert!(w <= 2_000, "seed {seed}, year {year}: wealth {w}");
            let id = civ["id"].as_u64().unwrap();
            if civ["endedYear"].is_null() && civ["stage"].as_u64().unwrap() > 1 {
                wealth.insert(id, w as f64);
            } else {
                wealth.remove(&id);
            }
            if civ["age"].as_u64().unwrap() >= 4 && report.first_industrial.is_none() {
                report.first_industrial = Some(year);
            }
        }
        let smoggy = (1..regions).filter(|&r| sim.land(r).2 & SMOG != 0).count();
        if smoggy > 0 && report.first_smog.is_none() {
            report.first_smog = Some(year);
        }
        if year == -1000 {
            let total: u32 = (1..regions).map(|r| u32::from(sim.land(r).3)).sum();
            report.early_average = f64::from(total) / land as f64;
        }
        if year == 2300 {
            let mut all: Vec<u8> = (1..regions).map(|r| sim.land(r).3).collect();
            all.sort_unstable_by(|a, b| b.cmp(a));
            report.late_top = all.into_iter().take(5).collect();
        }
        if year % 100 == 0 && (1500..=2400).contains(&year) && wealth.len() > 1 {
            let rich = wealth.values().copied().fold(0.0, f64::max);
            let poor = wealth.values().copied().fold(f64::MAX, f64::min);
            report.richest_ratio = report.richest_ratio.max(rich / poor.max(1.0));
        }
        if year == 2500 {
            report.smog_at_end = smoggy;
        }
    }
    report
}

#[test]
fn economy_follows_the_ages() {
    for seed in [42, 7, 1234] {
        let r = run(seed);
        eprintln!(
            "seed {seed}: events {} crashes {} industrial {:?} smog {:?} smog end {}/{} early {:.1} top {:?} ratio {:.1}",
            r.economy_events,
            r.crashes,
            r.first_industrial,
            r.first_smog,
            r.smog_at_end,
            r.land,
            r.early_average,
            r.late_top,
            r.richest_ratio
        );
        assert!(r.crashes >= 1, "seed {seed}: no crash");
        // The 18 Dec feature waves (insurance, guilds, cattle plagues) added economy lines: ceiling 620 -> 760.
        // 21 Dec: debasements of the coin (0321) add a few more: ceiling 760 -> 820.
        // 22 Dec: fairs in market towns (0362) add some 50 more: ceiling 820 -> 880.
        assert!(
            (40..=880).contains(&r.economy_events),
            "seed {seed}: {} events",
            r.economy_events
        );
        assert!(
            r.early_average < 25.0,
            "seed {seed}: early {}",
            r.early_average
        );
        assert!(
            r.late_top.len() == 5 && r.late_top[4] > 200,
            "seed {seed}: {:?}",
            r.late_top
        );
        if let (Some(first), Some(smog)) = (r.first_industrial, r.first_smog) {
            assert!(smog >= first, "seed {seed}: smog before industry");
        }
        assert!(r.smog_at_end * 20 <= r.land, "seed {seed}: smog stays");
        assert!(
            r.richest_ratio >= 3.0,
            "seed {seed}: ratio {}",
            r.richest_ratio
        );
    }
}
