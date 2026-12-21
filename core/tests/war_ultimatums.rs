//! Ultimatums before war: a stronger realm demands tribute, land or submission.
//! A defender that gives in keeps the peace; one that refuses is attacked at once.

use std::collections::{BTreeMap, BTreeSet};

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [42, 7, 99];
const WAR: u64 = 0;
const DIPLOMACY: u64 = 2;

const DEMAND_WHY: &str = "a stronger neighbour at the border";
const ACCEPT_WHY: &str = "the price was cheaper than war";
const REFUSE_WHY: &str = "pride outweighed the odds";

/// What an ultimatum asked for, read from the demand itself.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum Kind {
    Tribute,
    Region,
    Vassalage,
}

#[derive(Debug, PartialEq)]
struct Case {
    year: i32,
    attacker: u64,
    defender: u64,
    accepted: bool,
    kind: Kind,
}

struct Report {
    cases: Vec<Case>,
    hash: String,
}

fn check_text(text: &str, at: &str) {
    assert!(text.chars().count() <= 120, "{at}: too long: {text}");
    assert!(text.ends_with('.'), "{at}: no full stop: {text}");
    assert!(!text.contains("**"), "{at}: double asterisk: {text}");
    assert!(!text.contains("  "), "{at}: double space: {text}");
    assert!(!text.contains('\u{2014}'), "{at}: em dash: {text}");
    let stars = text.matches('*').count();
    assert!(
        stars >= 2 && stars.is_multiple_of(2),
        "{at}: names not in asterisks: {text}"
    );
}

fn kind_of(text: &str) -> Kind {
    if text.contains("tribute") {
        Kind::Tribute
    } else if ["overlord", "kneel", "loyalty"]
        .iter()
        .any(|word| text.contains(word))
    {
        Kind::Vassalage
    } else {
        Kind::Region
    }
}

fn run(seed: u32) -> Report {
    let mut sim = Sim::new(seed);
    let mut cases = Vec::new();
    for _ in 0..YEARS {
        let before = sim.owners().to_vec();
        sim.tick();
        let year = sim.year();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        let events = changes["events"].as_array().unwrap();
        // The overlord each civ was left with this year, if it was reported.
        let mut overlords: BTreeMap<u64, u64> = BTreeMap::new();
        for civ in changes["civs"].as_array().unwrap() {
            overlords.insert(
                civ["id"].as_u64().unwrap(),
                civ["overlord"].as_u64().unwrap(),
            );
        }
        let mut pending: Option<(Value, Kind)> = None;
        for (index, event) in events.iter().enumerate() {
            let why = event["why"].as_str().unwrap_or("");
            let at = format!("seed {seed}, year {year}: {}", event["text"]);
            match why {
                DEMAND_WHY => {
                    assert!(pending.is_none(), "{at}: two demands at once");
                    assert_eq!(event["type"].as_u64(), Some(DIPLOMACY), "{at}");
                    assert_eq!(event["major"].as_bool(), Some(false), "{at}");
                    assert!(
                        event["region"].as_u64().is_some_and(|region| region >= 1),
                        "{at}: no region"
                    );
                    let text = event["text"].as_str().unwrap();
                    check_text(text, &at);
                    let civs = event["civs"].as_array().unwrap();
                    assert_eq!(civs.len(), 2, "{at}");
                    let (a, d) = (civs[0].as_u64().unwrap(), civs[1].as_u64().unwrap());
                    assert_ne!(a, d, "{at}: a realm demanded from itself");
                    pending = Some((event.clone(), kind_of(text)));
                }
                ACCEPT_WHY | REFUSE_WHY => {
                    let (demand, kind) = pending
                        .take()
                        .unwrap_or_else(|| panic!("{at}: an answer without a demand"));
                    let accepted = why == ACCEPT_WHY;
                    assert_eq!(event["type"].as_u64(), Some(DIPLOMACY), "{at}");
                    assert_eq!(event["major"].as_bool(), Some(false), "{at}");
                    let text = event["text"].as_str().unwrap();
                    check_text(text, &at);
                    let civs = event["civs"].as_array().unwrap();
                    assert_eq!(civs.len(), 2, "{at}");
                    let (a, d) = (civs[0].as_u64().unwrap(), civs[1].as_u64().unwrap());
                    let asked = demand["civs"].as_array().unwrap();
                    assert_eq!(
                        (a, d),
                        (asked[0].as_u64().unwrap(), asked[1].as_u64().unwrap()),
                        "{at}: the answer names other realms"
                    );
                    // A refusal is followed at once by the declaration of war.
                    let next = events.get(index + 1);
                    let declared = next.is_some_and(|next| {
                        next["type"].as_u64() == Some(WAR)
                            && next["civs"][0].as_u64() == Some(a)
                            && next["civs"][1].as_u64() == Some(d)
                    });
                    if accepted {
                        assert!(!declared, "{at}: war followed an accepted ultimatum");
                    } else {
                        assert!(declared, "{at}: no war followed a refusal");
                    }
                    let moved: Vec<u16> = (0..before.len() as u16)
                        .filter(|&region| {
                            before[region as usize] == d as u16
                                && sim.owners()[region as usize] == a as u16
                        })
                        .collect();
                    if accepted {
                        match kind {
                            Kind::Vassalage => assert_eq!(
                                overlords.get(&d),
                                Some(&a),
                                "{at}: submission left no overlord"
                            ),
                            Kind::Region => {
                                let region = demand["region"].as_u64().unwrap() as u16;
                                assert!(
                                    moved.contains(&region),
                                    "{at}: the demanded region did not change hands"
                                );
                            }
                            Kind::Tribute => assert_ne!(
                                overlords.get(&d),
                                Some(&a),
                                "{at}: tribute made a vassal"
                            ),
                        }
                    }
                    cases.push(Case {
                        year,
                        attacker: a,
                        defender: d,
                        accepted,
                        kind,
                    });
                }
                _ => {}
            }
        }
        assert!(
            pending.is_none(),
            "seed {seed}, year {year}: a demand unanswered"
        );
    }
    Report {
        cases,
        hash: sim.state_hash(),
    }
}

#[test]
fn ultimatums_end_in_giving_in_or_in_war() {
    let mut kinds = BTreeSet::new();
    let mut accepted = 0;
    let mut refused = 0;
    for seed in SEEDS {
        let report = run(seed);
        println!(
            "seed {seed}: {} ultimatums, {} accepted",
            report.cases.len(),
            report.cases.iter().filter(|case| case.accepted).count()
        );
        for case in &report.cases {
            if case.accepted {
                accepted += 1;
                kinds.insert(case.kind);
            } else {
                refused += 1;
            }
        }
    }
    assert!(accepted > 0, "no ultimatum was accepted");
    assert!(refused > 0, "no ultimatum was refused");
    assert_eq!(
        kinds,
        BTreeSet::from([Kind::Tribute, Kind::Region, Kind::Vassalage]),
        "some kind of demand was never accepted"
    );
}

#[test]
fn the_same_seed_sends_the_same_ultimatums() {
    let a = run(42);
    let b = run(42);
    assert!(!a.cases.is_empty(), "seed 42 sent no ultimatum");
    assert_eq!(a.cases, b.cases);
    assert_eq!(a.hash, b.hash);
}
