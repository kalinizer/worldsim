//! Coin debasement: broke rulers stretch the coin, prices rise and merchants lose trust,
//! the bad years are remembered, and good money returns slowly.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const ECONOMY: u64 = 8;
const POLITICS: u64 = 9;
const YEARS: u32 = 5_500;
/// Years between one story of bad coin and the next in a realm, as in customs.rs.
const COIN_MEMORY_GAP: i64 = 150;

/// Which of the coin stories a text tells: 1 debasement, 2 rising prices, 3 lost trust,
/// 0 something else that happens to mention coin.
fn family(text: &str) -> u8 {
    let lower = text.to_lowercase();
    let any = |marks: [&str; 3]| marks.iter().any(|mark| lower.contains(mark));
    if any([
        "debased the coin",
        "less silver in each coin",
        "struck thin coins",
    ]) {
        1
    } else if any([
        "debased coin passed",
        "bread and cloth grew dear",
        "blaming the thin new coin",
    ]) {
        2
    } else if lower.contains("would not take the coin") {
        3
    } else {
        0
    }
}

#[derive(Default, PartialEq, Debug)]
struct CoinHistory {
    /// Year, civ and event id of each debasement.
    debased: Vec<(i64, u64, u64)>,
    /// Year, civ, event id and the debasement it blames, for rising prices.
    prices: Vec<(i64, u64, u64, u64)>,
    /// The same, for merchants losing trust in the coin.
    trust: Vec<(i64, u64, u64, u64)>,
    /// Year, civ and text of each custom or proverb about bad coin.
    proverbs: Vec<(i64, u64, String)>,
    /// The year coins were first made anywhere, from the money events.
    coin_invented: Option<i64>,
    hash: String,
}

fn check_text(seed: u32, year: i64, text: &str) {
    let at = format!("seed {seed}, year {year}: {text}");
    assert!(text.chars().count() <= 120, "too long: {at}");
    assert!(text.ends_with('.'), "no full stop: {at}");
    assert!(!text.contains("**"), "double asterisk: {at}");
    assert!(!text.contains("  "), "double space: {at}");
    assert!(!text.contains('\u{2014}'), "em dash: {at}");
    let stars = text.matches('*').count();
    assert!(stars >= 2 && stars.is_multiple_of(2), "bad names: {at}");
}

fn check_why(seed: u32, year: i64, event: &Value) {
    let why = event["why"].as_str().unwrap_or("");
    let at = format!("seed {seed}, year {year}: why {why:?}");
    assert!(
        !why.is_empty() && why.chars().count() <= 60,
        "bad why: {at}"
    );
    assert!(!why.ends_with('.'), "why ends with a stop: {at}");
    assert!(
        why.chars().next().is_some_and(|c| c.is_lowercase()),
        "why starts upper case: {at}"
    );
}

fn run(seed: u32) -> CoinHistory {
    let mut sim = Sim::new(seed);
    let mut out = CoinHistory::default();
    // Event id to the civ and year of the debasement it tells.
    let mut debased_at: BTreeMap<u64, (u64, i64)> = BTreeMap::new();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let kind = event["type"].as_u64().unwrap();
            let text = event["text"].as_str().unwrap();
            let lower = text.to_lowercase();
            if out.coin_invented.is_none()
                && family(text) == 0
                && (lower.contains("coins") || lower.contains("mint coins"))
            {
                out.coin_invented = Some(year);
            }
            if kind == POLITICS && lower.contains("coin") {
                check_text(seed, year, text);
                assert_eq!(event["major"].as_bool(), Some(false), "{text}");
                let civs = event["civs"].as_array().unwrap();
                assert_eq!(civs.len(), 1, "{text}");
                out.proverbs
                    .push((year, civs[0].as_u64().unwrap(), text.to_owned()));
                continue;
            }
            if kind != ECONOMY || family(text) == 0 {
                continue;
            }
            check_text(seed, year, text);
            assert_eq!(event["major"].as_bool(), Some(false), "{text}");
            let civs = event["civs"].as_array().unwrap();
            assert_eq!(civs.len(), 1, "{text}");
            let civ = civs[0].as_u64().unwrap();
            let id = event["id"].as_u64().unwrap();
            let cause = event["cause"].as_u64().unwrap_or(0);
            match family(text) {
                1 => {
                    assert_eq!(cause, 0, "debasement blamed another event: {text}");
                    check_why(seed, year, event);
                    debased_at.insert(id, (civ, year));
                    out.debased.push((year, civ, id));
                }
                _ => {
                    check_why(seed, year, event);
                    let &(blamed_civ, blamed_year) = debased_at.get(&cause).unwrap_or_else(|| {
                        panic!("seed {seed}, year {year}: {text} blames unknown event {cause}")
                    });
                    assert_eq!(blamed_civ, civ, "blames another realm: {text}");
                    assert!(blamed_year < year, "blames a later event: {text}");
                    if family(text) == 2 {
                        out.prices.push((year, civ, id, cause));
                    } else {
                        out.trust.push((year, civ, id, cause));
                    }
                }
            }
        }
    }
    out.hash = sim.state_hash();
    out
}

#[test]
fn debasement_comes_with_coins_prices_and_mistrust() {
    let (mut debased, mut prices, mut trust, mut proverbs) = (0, 0, 0, 0);
    for seed in [42, 7, 1234] {
        let h = run(seed);
        eprintln!(
            "seed {seed}: debased {} prices {} trust {} proverbs {} coin inventoried {:?}",
            h.debased.len(),
            h.prices.len(),
            h.trust.len(),
            h.proverbs.len(),
            h.coin_invented
        );
        assert!(!h.debased.is_empty(), "seed {seed}: no debasement");
        assert!(
            h.debased.len() <= 80,
            "seed {seed}: {} debasements is too many",
            h.debased.len()
        );
        assert!(!h.prices.is_empty(), "seed {seed}: no rising prices");
        assert!(!h.proverbs.is_empty(), "seed {seed}: no memory of bad coin");
        let coins = h.coin_invented.expect("coins were never made");
        for &(year, _, _) in &h.debased {
            assert!(
                year >= coins,
                "seed {seed}: debased in {year}, coins in {coins}"
            );
        }
        // One story of bad coin per realm per gap, as customs.rs keeps it.
        let mut last: BTreeMap<u64, i64> = BTreeMap::new();
        for &(year, civ, _) in &h.proverbs {
            if let Some(before) = last.insert(civ, year) {
                assert!(
                    year - before >= COIN_MEMORY_GAP,
                    "seed {seed}: bad coin told again after {} years",
                    year - before
                );
            }
        }
        debased += h.debased.len();
        prices += h.prices.len();
        trust += h.trust.len();
        proverbs += h.proverbs.len();
    }
    assert!(debased >= 3, "almost no debasement: {debased}");
    assert!(prices >= 3, "almost no rising prices: {prices}");
    assert!(trust >= 1, "no merchant lost trust in the coin: {trust}");
    assert!(proverbs >= 3, "almost no memory of bad coin: {proverbs}");
}

#[test]
fn debasement_is_deterministic_and_hashed() {
    let first = run(42);
    let second = run(42);
    assert_eq!(first, second);
    assert_eq!(first.hash.len(), 16);
    assert!(first.debased.len() > 1);
}
