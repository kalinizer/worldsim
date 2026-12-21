//! Famine in the fields: hunger kills harder the further a land is over what it can feed.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;

/// Famine stories written by the hunger step in `livelihood.rs`.
fn is_famine(text: &str) -> bool {
    (text.starts_with("Famine in ") && text.contains("starved"))
        || (text.starts_with("Too many mouths") && text.contains("died of hunger"))
        || (text.starts_with("The fields of") && text.ends_with("starved."))
        || (text.starts_with("Hunger took") && text.contains("could feed no more"))
}

/// One famine event, with the region's people before and after the year and how
/// crowded it was against every owned region.
#[derive(Debug, PartialEq)]
struct Famine {
    year: i32,
    region: u16,
    before: f64,
    after: f64,
    crowd_rank: f64,
    text: String,
}

fn check_text(seed: u32, text: &str) {
    assert!(text.chars().count() <= 120, "seed {seed}: {text}");
    assert!(text.ends_with('.'), "seed {seed}: {text}");
    assert!(
        !text.contains("**")
            && !text.contains("  ")
            && !text.contains('\u{2014}')
            && text.matches('*').count() == 2,
        "seed {seed}: {text}"
    );
}

/// Every famine event in a run, in order, plus the final state hash.
fn collect(seed: u32, years: u32) -> (Vec<Famine>, String, f64) {
    let mut sim = Sim::new(seed);
    let mut famines = Vec::new();
    for _ in 0..years {
        let before = sim.populations().to_vec();
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if !is_famine(text) {
                continue;
            }
            check_text(seed, text);
            assert_eq!(event["year"].as_i64(), Some(i64::from(sim.year())));
            assert_eq!(event["major"].as_bool(), Some(false), "seed {seed}: {text}");
            let civs = event["civs"].as_array().unwrap();
            assert_eq!(civs.len(), 1, "seed {seed}: {text}");
            let region = event["region"].as_u64().unwrap() as usize;
            assert_ne!(region, 0, "seed {seed}: {text}");
            let was = f64::from(before[region]);
            let crowd = was / (f64::from(sim.area(region)) * sim.fertility(region)).max(1.0);
            let mut all: Vec<f64> = (1..sim.owners().len())
                .filter(|&r| sim.owners()[r] != 0)
                .map(|r| {
                    f64::from(sim.populations()[r])
                        / (f64::from(sim.area(r)) * sim.fertility(r)).max(1.0)
                })
                .filter(|&c| c > 0.0)
                .collect();
            all.sort_by(f64::total_cmp);
            let rank = all.iter().filter(|&&c| c < crowd).count() as f64 / all.len().max(1) as f64;
            famines.push(Famine {
                year: sim.year(),
                region: region as u16,
                before: was,
                after: f64::from(sim.populations()[region]),
                crowd_rank: rank,
                text: text.to_owned(),
            });
        }
    }
    let total: f64 = sim.populations().iter().map(|&p| f64::from(p)).sum();
    (famines, sim.state_hash(), total)
}

#[test]
fn crowded_lands_starve_and_thin_out() {
    for seed in [42, 7, 99] {
        let (famines, _, total) = collect(seed, YEARS);
        println!("seed {seed}: {} famine events", famines.len());
        assert!(
            (50..1_000).contains(&famines.len()),
            "seed {seed}: {} famine events",
            famines.len()
        );
        assert!(total > 1.0e7, "seed {seed}: {total} people left");

        let shrank = famines.iter().filter(|f| f.after < f.before).count();
        assert!(
            shrank * 10 >= famines.len() * 9,
            "seed {seed}: only {shrank} of {} famine regions shrank",
            famines.len()
        );

        // Famine falls on the crowded: most struck regions are fuller than the
        // average owned region, and the typical famine takes a real share of them.
        let crowded = famines.iter().filter(|f| f.crowd_rank > 0.5).count();
        assert!(
            crowded * 2 > famines.len(),
            "seed {seed}: only {crowded} of {} famine regions were crowded",
            famines.len()
        );
        let mut shares: Vec<f64> = famines
            .iter()
            .map(|f| (f.before - f.after) / f.before.max(1.0))
            .collect();
        shares.sort_by(f64::total_cmp);
        let median = shares[shares.len() / 2];
        assert!(median > 0.02, "seed {seed}: median famine loss {median}");
        assert!(
            shares[shares.len() - 1] > 0.15,
            "seed {seed}: no hard famine"
        );

        // Famine years come in order, each with a region and a valid story.
        let mut last: i32 = i32::MIN;
        for famine in &famines {
            assert!(famine.year >= last);
            last = famine.year;
            assert_ne!(famine.region, 0);
            assert!(is_famine(&famine.text));
        }
    }
}

#[test]
fn famine_is_deterministic() {
    let first = collect(42, 1_500);
    let second = collect(42, 1_500);
    assert!(!first.0.is_empty(), "no famine in 1,500 years");
    assert_eq!(first, second);
    assert_eq!(first.1.len(), 16);
}
