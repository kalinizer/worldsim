//! Toll stations and border posts: realms charge tolls on the great roads and
//! shut their frontiers in war.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 3] = [3, 42, 77];
const ECONOMY: u64 = 8;
const DIPLOMACY: u64 = 2;
const MEDIEVAL: u64 = 2;

#[derive(Clone)]
struct Realm {
    age: u64,
    stage: u64,
    ended: Option<i64>,
}

#[derive(Default)]
struct Seen {
    tolls: usize,
    closures: usize,
    reopenings: usize,
    first_toll: Option<i64>,
    first_medieval: Option<i64>,
    /// Borders told as closed and not yet told as reopened, by pair.
    shut: BTreeMap<(u64, u64), i64>,
}

fn check_text(seed: u32, year: i64, text: &str) {
    let at = format!("seed {seed}, year {year}: {text}");
    assert!(text.chars().count() <= 120, "too long: {at}");
    assert!(!text.contains("**"), "double asterisk: {at}");
    assert!(!text.contains("  "), "double space: {at}");
    assert!(!text.contains('\u{2014}'), "em dash: {at}");
    assert!(text.ends_with('.'), "no full stop: {at}");
    assert_eq!(text.matches('*').count() % 2, 0, "odd stars: {at}");
    assert!(text.contains('*'), "no named realm: {at}");
}

fn is_toll(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    (lower.contains("toll") && !lower.contains("without toll"))
        || lower.contains("border post")
        || lower.contains("every cart")
}

fn is_closure(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    lower.contains("closed the border")
        || lower.contains("border posts between")
        || lower.contains("frontier posts")
        || lower.contains("barred the frontier")
}

fn is_reopening(text: &str) -> bool {
    let lower = text.to_ascii_lowercase();
    lower.contains("reopened their border")
        || lower.contains("frontier between")
        || lower.contains("border reopened")
        || lower.contains("peace reopened the road")
}

fn read(changes: &Value, realms: &mut BTreeMap<u64, Realm>, seen: &mut Seen, seed: u32) {
    let year = changes["year"].as_i64().unwrap();
    for civ in changes["civs"].as_array().unwrap() {
        let id = civ["id"].as_u64().unwrap();
        let entry = realms.entry(id).or_insert(Realm {
            age: 0,
            stage: 0,
            ended: None,
        });
        entry.age = civ["age"].as_u64().unwrap();
        entry.stage = civ["stage"].as_u64().unwrap();
        entry.ended = civ["endedYear"].as_i64();
        if entry.age >= MEDIEVAL && entry.stage > 0 {
            seen.first_medieval.get_or_insert(year);
        }
    }
    for event in changes["events"].as_array().unwrap() {
        let kind = event["type"].as_u64().unwrap();
        let text = event["text"].as_str().unwrap();
        let toll = kind == ECONOMY && is_toll(text);
        let closure = kind == DIPLOMACY && is_closure(text);
        let reopening = kind == DIPLOMACY && is_reopening(text);
        if !toll && !closure && !reopening {
            continue;
        }
        check_text(seed, year, text);
        let civs: Vec<u64> = event["civs"]
            .as_array()
            .unwrap()
            .iter()
            .map(|civ| civ.as_u64().unwrap())
            .collect();
        assert!((1..=4).contains(&civs.len()), "seed {seed}: {text}");
        for id in &civs {
            let realm = realms.get(id).expect("event names a civ never sent");
            assert!(
                realm.stage > 0,
                "seed {seed}, year {year}: tribe named in {text}"
            );
            assert!(
                realm.ended.is_none_or(|end| end >= year),
                "seed {seed}, year {year}: dead civ {id} named in {text}"
            );
        }
        if toll {
            let medieval = seen
                .first_medieval
                .expect("tolls before any realm reached the medieval age");
            assert!(
                year >= medieval,
                "seed {seed}: toll in {year} before {medieval}"
            );
            assert!(
                civs.iter().any(|id| realms[id].age >= MEDIEVAL),
                "seed {seed}, year {year}: no medieval realm in {text}"
            );
            seen.tolls += 1;
            seen.first_toll.get_or_insert(year);
        } else {
            assert!(
                civs.iter().any(|id| realms[id].age >= MEDIEVAL),
                "seed {seed}, year {year}: border story before the medieval age in {text}"
            );
            let key = (civs[0].min(civs[1]), civs[0].max(civs[1]));
            if closure {
                seen.closures += 1;
                *seen.shut.entry(key).or_insert(0) += 1;
            } else {
                seen.reopenings += 1;
                let shut = seen
                    .shut
                    .get_mut(&key)
                    .expect("a border reopened that was never told as closed");
                assert!(*shut > 0, "seed {seed}: border of {key:?} reopened twice");
                *shut -= 1;
            }
        }
    }
}

fn run(seed: u32) -> Seen {
    let mut sim = Sim::new(seed);
    let mut realms = BTreeMap::new();
    let mut seen = Seen::default();
    let first: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
    read(&first, &mut realms, &mut seen, seed);
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        read(&changes, &mut realms, &mut seen, seed);
    }
    seen
}

#[test]
fn tolls_and_borders_tell_their_story() {
    let (mut tolls, mut closures, mut reopenings) = (0, 0, 0);
    for seed in SEEDS {
        let seen = run(seed);
        eprintln!(
            "seed {seed}: tolls {} closures {} reopenings {} still shut {}, first toll {:?}",
            seen.tolls,
            seen.closures,
            seen.reopenings,
            seen.shut.values().filter(|&&count| count > 0).count(),
            seen.first_toll,
        );
        assert!(seen.tolls >= 5, "seed {seed}: only {} tolls", seen.tolls);
        assert!(seen.tolls <= 48, "seed {seed}: {} tolls", seen.tolls);
        assert!(
            seen.closures <= 20,
            "seed {seed}: {} closures",
            seen.closures
        );
        assert!(
            seen.reopenings <= 14,
            "seed {seed}: {} reopenings",
            seen.reopenings
        );
        tolls += seen.tolls;
        closures += seen.closures;
        reopenings += seen.reopenings;
    }
    assert!(closures >= 1, "no border ever closed");
    assert!(reopenings >= 1, "no border ever reopened");
    eprintln!("total: tolls {tolls}, closures {closures}, reopenings {reopenings}");
}

#[test]
fn tolls_repeat_for_the_same_seed() {
    let mut a = Sim::new(42);
    let mut b = Sim::new(42);
    let mut texts_a = Vec::new();
    let mut texts_b = Vec::new();
    for _ in 0..4_500 {
        a.tick();
        b.tick();
        for (sim, texts) in [(&mut a, &mut texts_a), (&mut b, &mut texts_b)] {
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                let kind = event["type"].as_u64().unwrap();
                if (kind == ECONOMY && is_toll(text))
                    || (kind == DIPLOMACY && (is_closure(text) || is_reopening(text)))
                {
                    texts.push(text.to_owned());
                }
            }
        }
    }
    assert_eq!(texts_a, texts_b);
    assert!(!texts_a.is_empty(), "no tolls in 4500 years");
    assert_eq!(a.state_hash(), b.state_hash());
}
