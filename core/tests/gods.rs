//! The god game: it must not touch a world without a god, must repeat exactly, and must
//! never make a people invincible.

use serde_json::Value;
use world_sim_core::Sim;

const ASCEND: u8 = 0;
const SIGN: u8 = 3;
const HARVEST: u8 = 5;
const CHOSEN: u8 = 10;
const LAW: u8 = 12;
const DROUGHT: u8 = 15;
const KINDNESS: u8 = 22;
const ANSWER: u8 = 23;
const FOLLOW: u8 = 24;
const LIVE: u8 = 32;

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

#[test]
fn asking_changes_nothing_while_nobody_plays() {
    let (mut asked, mut left_alone) = (Sim::new(42), Sim::new(42));
    for _ in 0..300 {
        asked.tick();
        left_alone.tick();
        assert_eq!(asked.god_json(), "null");
        asked.quote_json(HARVEST, 1, 0);
        assert_eq!(json(&asked.act_json(HARVEST, 1, 0))["done"], false);
        asked.begin_round();
        assert_eq!(asked.report_json(), "null");
    }
    assert_eq!(asked.state_hash(), left_alone.state_hash());
}

#[test]
fn the_same_acts_give_the_same_history() {
    let play = || {
        let (mut sim, tribe) = awake(42);
        sim.act_json(LAW, 0, 3);
        sim.act_json(FOLLOW, 0, 0);
        run(&mut sim, 60);
        sim.act_json(CHOSEN, 0, 0);
        sim.act_json(HARVEST, tribe, 0);
        run(&mut sim, 900);
        (sim.state_hash(), sim.god_json())
    };
    assert_eq!(play(), play());
}

#[test]
fn looking_is_free() {
    let (mut looked, _) = awake(7);
    let (mut blind, _) = awake(7);
    for _ in 0..400 {
        looked.begin_round();
        looked.tick();
        looked.god_json();
        looked.report_json();
        looked.quote_json(LAW, 0, 2);
        looked.summary_json();
        blind.tick();
    }
    assert_eq!(looked.state_hash(), blind.state_hash());
}

#[test]
fn acts_change_history() {
    let (mut acted, tribe) = awake(42);
    let (mut idle, _) = awake(42);
    acted.act_json(HARVEST, tribe, 0);
    run(&mut acted, 200);
    run(&mut idle, 200);
    assert_ne!(acted.state_hash(), idle.state_hash());
}

#[test]
fn a_refused_act_costs_nothing() {
    let (mut sim, _) = awake(42);
    let before = sim.state_hash();
    for (kind, target, choice) in [
        (LAW, 0, 999),
        (HARVEST, 60_000, 0),
        (99, 0, 0),
        (ANSWER, 4_000, 0),
        (SIGN, 0, 40),
    ] {
        let outcome = json(&sim.act_json(kind, target, choice));
        assert_eq!(outcome["done"], false, "act {kind}");
        assert_ne!(outcome["text"], "");
    }
    assert_eq!(sim.state_hash(), before);
    assert_eq!(
        json(&sim.act_json(ASCEND, 2, 0))["done"],
        false,
        "only one player"
    );
}

#[test]
fn a_mortal_life_ends_and_the_god_returns() {
    let (mut sim, tribe) = awake(11);
    run(&mut sim, 60);
    assert_eq!(json(&sim.act_json(LIVE, 0, 4))["done"], true);
    assert_eq!(
        json(&sim.act_json(HARVEST, tribe, 0))["done"],
        false,
        "a mortal has no powers"
    );
    run(&mut sim, 82);
    let god = json(&sim.god_json());
    assert!(god["life"].is_null());
    assert_eq!(god["lives"].as_array().unwrap().len(), 1);
}

#[test]
fn every_text_reads_well_through_whole_histories() {
    for seed in [3, 42, 77] {
        let (mut sim, _) = awake(seed);
        sim.act_json(FOLLOW, 0, 0);
        for round in 0..110u32 {
            sim.begin_round();
            let god = json(&sim.god_json());
            for prayer in god["prayers"].as_array().unwrap() {
                sim.act_json(ANSWER, prayer["id"].as_u64().unwrap() as u32, 0);
            }
            sim.act_json(KINDNESS, 0, round % 8);
            for act in god["acts"].as_array().unwrap() {
                // One of everything, over time.
                let kind = act["kind"].as_u64().unwrap() as u8;
                if kind != LIVE && u32::from(kind) % 7 == round % 7 {
                    let choices = act["choices"].as_array().unwrap();
                    let choice = choices
                        .get(round as usize % choices.len().max(1))
                        .map_or(0, |c| c["id"].as_u64().unwrap() as u32);
                    let target = match act["aim"].as_str().unwrap() {
                        "realm" => god["civ"].as_u64().unwrap() as u32,
                        "region" => 100 + round * 9,
                        "law" => god["laws"][0]["id"].as_u64().unwrap_or(0) as u32,
                        "god" => 1 + round % 6,
                        _ => choice,
                    };
                    sim.act_json(kind, target, choice);
                }
            }
            for offer in god["offers"].as_array().unwrap() {
                sim.act_json(27, offer["id"].as_u64().unwrap() as u32, 0);
            }
            run(&mut sim, 50);
            for text in [sim.god_json(), sim.report_json()] {
                for bad in ["**", "  ", "{", "}"] {
                    let plain: Vec<String> = texts(&json(&text));
                    for line in plain {
                        assert!(!line.contains(bad), "seed {seed}: {line}");
                    }
                }
            }
        }
        let god = json(&sim.god_json());
        assert!(god["since"].is_i64());
    }
}

/// Every string inside a JSON value.
fn texts(value: &Value) -> Vec<String> {
    match value {
        Value::String(text) => vec![text.clone()],
        Value::Array(list) => list.iter().flat_map(texts).collect(),
        Value::Object(map) => map.values().flat_map(texts).collect(),
        _ => Vec::new(),
    }
}

#[test]
fn wrath_hurts_and_is_remembered() {
    let (mut sim, tribe) = awake(42);
    run(&mut sim, 400);
    let before = json(&sim.god_json());
    let outcome = json(&sim.act_json(DROUGHT, before["civ"].as_u64().unwrap() as u32, 0));
    assert_eq!(outcome["done"], true, "{outcome} {tribe}");
    let after = json(&sim.god_json());
    assert_eq!(after["mood"], "feared");
    assert!(after["favor"].as_f64() < before["favor"].as_f64());
}
