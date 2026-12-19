//! Cargo insurance: late coastal and trading realms cover ships and cargo,
//! pay claims when routes close or storms hit, and pay a small premium.

use serde_json::Value;
use world_sim_core::Sim;

const ECONOMY: u64 = 8;
const DISASTER: u64 = 6;

#[derive(Default)]
struct Seen {
    insured_events: usize,
    claims: usize,
    storms: usize,
    first_insurance: Option<i64>,
    first_industrial: Option<i64>,
}

fn check_text(seed: u32, year: i64, text: &str) {
    let at = format!("seed {seed}, year {year}: {text}");
    assert!(text.chars().count() <= 120, "too long: {at}");
    assert!(!text.contains("**"), "double asterisk: {at}");
    assert!(!text.contains("  "), "double space: {at}");
    assert!(!text.contains('—'), "em dash: {at}");
    assert!(text.ends_with('.'), "no full stop: {at}");
    assert!(text.contains('*'), "no named realm: {at}");
}

fn run(seed: u32) -> Seen {
    let mut sim = Sim::new(seed);
    let mut seen = Seen::default();
    for _ in 0..5_500 {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            if civ["age"].as_u64().unwrap() >= 4 && seen.first_industrial.is_none() {
                seen.first_industrial = Some(year);
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let kind = event["type"].as_u64().unwrap();
            let text = event["text"].as_str().unwrap();
            let lower = text.to_lowercase();
            if lower.contains("insur") {
                check_text(seed, year, text);
                seen.insured_events += 1;
                if lower.contains("paid") || lower.contains("covered") || lower.contains("cover") {
                    seen.claims += 1;
                }
                seen.first_insurance = Some(seen.first_insurance.map_or(year, |y| y.min(year)));
            }
            if kind == DISASTER
                && (lower.contains("storm") || lower.contains("storms"))
                && (lower.contains("cargo") || lower.contains("fleets") || lower.contains("ships"))
            {
                check_text(seed, year, text);
                seen.storms += 1;
            }
            if kind == ECONOMY && lower.contains("insur") {
                assert!(text.contains('*'), "insurance without a name: {text}");
            }
        }
    }
    seen
}

#[test]
fn insurance_arrives_late_and_pays_claims() {
    let (mut insured, mut claims, mut storms) = (0, 0, 0);
    for seed in [42, 7, 1234] {
        let seen = run(seed);
        eprintln!(
            "seed {seed}: insurance {} claims {} storms {} first {:?} industrial {:?}",
            seen.insured_events,
            seen.claims,
            seen.storms,
            seen.first_insurance,
            seen.first_industrial
        );
        let industrial = seen.first_industrial.expect("seed never reached industry");
        if let Some(year) = seen.first_insurance {
            assert!(
                year >= industrial,
                "seed {seed}: insurance in {year} before industry in {industrial}"
            );
        }
        insured += seen.insured_events;
        claims += seen.claims;
        storms += seen.storms;
    }
    assert!(insured >= 2, "almost no insurance events: {insured}");
    assert!(claims >= 1, "no insurance claims: {claims}");
    assert!(storms >= 1, "no storms hit late realms: {storms}");
}

#[test]
fn insurance_history_is_deterministic() {
    let mut a = Sim::new(42);
    let mut b = Sim::new(42);
    for _ in 0..5_200 {
        a.tick();
        b.tick();
    }
    assert_eq!(a.state_hash(), b.state_hash());
}
