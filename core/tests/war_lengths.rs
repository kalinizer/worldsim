//! 1220: wars must not run forever and peace must not vanish. A war runs from the first war event between
//! two realms to the peace that ends it.

use std::collections::BTreeMap;

use world_sim_core::Sim;

/// Average years between two wars of the same pair must be at least this.
const MIN_PEACE: f64 = 10.0;
/// Years without a war event between two realms after which their fighting counts as over.
const QUIET: i64 = 40;

fn wars(seed: u32, years: u32) -> (Vec<i64>, Vec<i64>) {
    let mut sim = Sim::new(seed);
    // Per pair: when its last war ended.
    // Per pair: when its current fighting began and when it was last heard of. A raid between two
    // realms at peace also lands here, so fighting that falls quiet for QUIET years starts afresh.
    let mut open: BTreeMap<(u64, u64), (i64, i64)> = BTreeMap::new();
    let mut ended: BTreeMap<(u64, u64), i64> = BTreeMap::new();
    let (mut war, mut peace) = (Vec::new(), Vec::new());
    for _ in 0..years {
        sim.tick();
        let changes: serde_json::Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for e in changes["events"].as_array().unwrap() {
            let civs = e["civs"].as_array().unwrap();
            if e["type"] != 0 || civs.len() != 2 {
                continue;
            }
            let (a, b) = (civs[0].as_u64().unwrap(), civs[1].as_u64().unwrap());
            let pair = (a.min(b), a.max(b));
            let year = e["year"].as_i64().unwrap();
            let why = e["why"].as_str().unwrap_or("");
            // The war end lines always give one of these reasons (war.rs make_peace).
            if let Some((start, last)) = open.get_mut(&pair)
                && year - *last > QUIET
            {
                *start = year;
            }
            if why.starts_with("the victor kept") || why == "neither side could win" {
                if let Some((start, _)) = open.remove(&pair) {
                    war.push(year - start + 1);
                    ended.insert(pair, year);
                }
            } else if let Some((_, last)) = open.get_mut(&pair) {
                *last = year;
            } else {
                open.insert(pair, (year, year));
                if let Some(last) = ended.get(&pair) {
                    peace.push(year - last);
                }
            }
        }
    }
    (war, peace)
}

#[test]
fn wars_and_peace_have_sane_lengths() {
    for seed in [7, 42] {
        let (war, peace) = wars(seed, 4000);
        assert!(
            war.len() >= 10,
            "seed {seed}: only {} wars in 4000 years",
            war.len()
        );
        let mean = |v: &[i64]| v.iter().sum::<i64>() as f64 / v.len().max(1) as f64;
        let (w, p) = (mean(&war), mean(&peace));
        eprintln!(
            "seed {seed}: {} wars, mean {w:.1} years; mean peace between rematches {p:.1} years",
            war.len()
        );
        assert!(
            (1.0..=40.0).contains(&w),
            "seed {seed}: wars last {w:.1} years on average"
        );
        assert!(
            peace.is_empty() || p >= MIN_PEACE,
            "seed {seed}: peace lasts {p:.1} years on average"
        );
        let longest = war.iter().max().copied().unwrap_or(0);
        assert!(longest <= 200, "seed {seed}: one war ran {longest} years");
    }
}
