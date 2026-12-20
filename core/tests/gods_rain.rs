//! Bring rain: a god act at the end of the act list that ends a drought in a realm.

use serde_json::Value;
use world_sim_core::{Sim, contract::land_state};

const ASCEND: u8 = 0;
const DROUGHT: u8 = 15;
const REMEMBER: u8 = 36;
const BRING_RAIN: u8 = 37;

fn json(text: &str) -> Value {
    serde_json::from_str(text).unwrap()
}

/// The first tribe in the list.
fn first_tribe(sim: &mut Sim) -> u32 {
    json(&sim.take_changes_json())["civs"][0]["id"]
        .as_u64()
        .unwrap() as u32
}

fn run(sim: &mut Sim, years: u32) {
    for _ in 0..years {
        sim.tick();
    }
}

fn awake(seed: u32) -> (Sim, u32) {
    let mut sim = Sim::new(seed);
    let tribe = first_tribe(&mut sim);
    assert_eq!(json(&sim.act_json(ASCEND, tribe, 0))["done"], true);
    (sim, tribe)
}

fn own_civ(sim: &Sim) -> Option<u32> {
    let god = json(&sim.god_json());
    let civ = god["civ"].as_u64().unwrap_or(0) as u32;
    (civ != 0).then_some(civ)
}

fn owned_regions(sim: &Sim, civ: u32) -> Vec<usize> {
    sim.owners()
        .iter()
        .enumerate()
        .skip(1)
        .filter(|&(_, &owner)| u32::from(owner) == civ)
        .map(|(region, _)| region)
        .collect()
}

fn dry_regions(sim: &Sim, civ: u32) -> Vec<usize> {
    owned_regions(sim, civ)
        .into_iter()
        .filter(|&region| sim.land(region).2 & land_state::DROUGHT != 0)
        .collect()
}

fn check_text(text: &str) {
    assert!(!text.is_empty());
    assert!(text.chars().count() <= 120, "too long: {text}");
    assert!(!text.contains("**"), "double stars: {text}");
    assert!(!text.contains("  "), "double space: {text}");
    assert!(!text.contains('\u{2014}'), "em dash: {text}");
    assert!(
        !text.contains('{') && !text.contains('}'),
        "unfilled: {text}"
    );
    assert!(text.ends_with('.'), "no full stop: {text}");
}

/// Waits for enough favor for every act in the list, or a few centuries at most.
fn wait_for_favor(sim: &mut Sim, civ: u32, kinds: &[u8], extra: u64, max_years: u32) -> bool {
    for _ in 0..max_years {
        let god = json(&sim.god_json());
        if god["civ"].as_u64() != Some(u64::from(civ)) {
            return false;
        }
        let need: u64 = kinds
            .iter()
            .map(|&kind| {
                json(&sim.quote_json(kind, civ, 0))["cost"]
                    .as_u64()
                    .unwrap_or(0)
            })
            .sum();
        if god["favor"].as_f64().unwrap_or(0.0) >= (need + extra) as f64 {
            return true;
        }
        sim.tick();
    }
    false
}

#[test]
fn bring_rain_is_listed_at_the_end_of_the_acts() {
    let (sim, _) = awake(42);
    let god = json(&sim.god_json());
    let acts = god["acts"].as_array().unwrap();
    let act = acts
        .iter()
        .find(|act| act["kind"].as_u64() == Some(u64::from(BRING_RAIN)))
        .expect("Bring rain is in the view");
    assert_eq!(act["name"], "Bring rain");
    assert_eq!(act["group"], "Give");
    assert_eq!(act["aim"], "realm");
    let note = act["note"].as_str().unwrap();
    check_text(note);
    let remember = acts
        .iter()
        .find(|act| act["kind"].as_u64() == Some(u64::from(REMEMBER)))
        .expect("previous act keeps its number");
    assert_eq!(remember["name"], "Carry a memory");

    let civ = god["civ"].as_u64().unwrap() as u32;
    let quote = json(&sim.quote_json(BRING_RAIN, civ, 0));
    assert!(quote["cost"].as_u64().unwrap() > 0);
    assert!(quote["odds"].as_u64().unwrap() <= 100);
    assert_eq!(quote["blocked"], "");
}

#[test]
fn rain_does_nothing_when_nobody_is_god() {
    let mut sim = Sim::new(42);
    run(&mut sim, 20);
    let before = sim.state_hash();
    let quote = json(&sim.quote_json(BRING_RAIN, 1, 0));
    assert_eq!(quote["blocked"], "You are nobody's god yet.");
    let outcome = json(&sim.act_json(BRING_RAIN, 1, 0));
    assert_eq!(outcome["done"], false);
    assert_ne!(outcome["text"], "");
    assert_eq!(sim.state_hash(), before);
}

#[test]
fn a_refused_rain_act_costs_nothing() {
    let (mut sim, _) = awake(42);
    run(&mut sim, 20);
    let before = sim.state_hash();
    let quote = json(&sim.quote_json(BRING_RAIN, 60_000, 0));
    assert_eq!(quote["blocked"], "Choose a people first.");
    let outcome = json(&sim.act_json(BRING_RAIN, 60_000, 0));
    assert_eq!(outcome["done"], false);
    assert_eq!(outcome["took"], false);
    assert_ne!(outcome["text"], "");
    assert_eq!(sim.state_hash(), before);
}

#[test]
fn rain_is_in_the_report_with_its_label() {
    let (mut sim, _) = awake(42);
    let civ = own_civ(&sim).unwrap();
    sim.begin_round();
    let outcome = json(&sim.act_json(BRING_RAIN, civ, 0));
    assert_eq!(outcome["done"], true);
    check_text(outcome["text"].as_str().unwrap());
    if outcome["took"] == true {
        let god = json(&sim.god_json());
        let blessings = god["blessings"].as_array().unwrap();
        assert!(blessings.iter().any(|b| b[0] == "Rain"), "{god}");
    }
    let report = json(&sim.report_json());
    let deeds = report["deeds"].as_array().unwrap();
    assert!(
        deeds.iter().any(|deed| deed["name"] == "Bring rain"),
        "{report}"
    );
    for deed in deeds.iter().filter(|deed| deed["name"] == "Bring rain") {
        check_text(deed["text"].as_str().unwrap());
    }
}

#[test]
fn bring_rain_ends_a_drought_in_the_realm() {
    let mut succeeded = 0;
    // The god's own people often hold no land by year 500, and rain takes hold by chance, so
    // worlds are tried one after another until rain has taken hold in one of them.
    for seed in 1..=60 {
        if succeeded >= 1 {
            break;
        }
        let (mut sim, _) = awake(seed);
        run(&mut sim, 500);
        let Some(civ) = own_civ(&sim) else {
            continue;
        };
        if owned_regions(&sim, civ).is_empty() {
            continue;
        }
        assert!(
            wait_for_favor(&mut sim, civ, &[DROUGHT, BRING_RAIN], 3, 400),
            "seed {seed}: never saved enough favor"
        );
        let before = sim.state_hash();
        let drought = json(&sim.act_json(DROUGHT, civ, 0));
        assert_eq!(drought["done"], true, "seed {seed}: {drought}");
        run(&mut sim, 1);
        assert!(
            !dry_regions(&sim, civ).is_empty(),
            "seed {seed}: drought never reached the land"
        );
        assert_ne!(sim.state_hash(), before);

        let outcome = json(&sim.act_json(BRING_RAIN, civ, 0));
        assert_eq!(outcome["done"], true, "seed {seed}: {outcome}");
        check_text(outcome["text"].as_str().unwrap());
        if outcome["took"] == true {
            assert!(
                dry_regions(&sim, civ).is_empty(),
                "seed {seed}: rain left the land dry"
            );
            succeeded += 1;
        } else {
            assert!(
                !dry_regions(&sim, civ).is_empty(),
                "seed {seed}: failed rain ended the drought anyway"
            );
        }
    }
    assert!(succeeded >= 1, "no seed had rain take hold");
}

#[test]
fn rain_histories_repeat_exactly() {
    let play = || {
        let (mut sim, _) = awake(42);
        let civ = own_civ(&sim).unwrap();
        let first = sim.act_json(BRING_RAIN, civ, 0);
        run(&mut sim, 60);
        let drought = sim.act_json(DROUGHT, civ, 0);
        let second = sim.act_json(BRING_RAIN, civ, 0);
        run(&mut sim, 120);
        (
            first,
            drought,
            second,
            sim.state_hash(),
            sim.god_json(),
            sim.report_json(),
        )
    };
    assert_eq!(play(), play());
}
