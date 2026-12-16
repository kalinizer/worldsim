//! Coalitions, alliances, world wars and nuclear weapons, seen from outside.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 5] = [1, 2, 3, 4, 5];
const YEARS: u32 = 5_500;
const FALLOUT: u8 = 32;

#[derive(Default)]
struct Report {
    events: usize,
    world_wars: usize,
    strikes: usize,
    first_world_war: Option<i64>,
    coalitions: usize,
    kinds: [usize; 4],
}

fn contains(text: &str, words: &[&str]) -> bool {
    words.iter().any(|w| text.contains(w))
}

fn run(seed: u32, print: bool) -> Report {
    let mut sim = Sim::new(seed);
    let mut report = Report::default();
    let mut blocs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut ended: BTreeMap<u64, Value> = BTreeMap::new();
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut fallout_since: BTreeMap<usize, i64> = BTreeMap::new();
    let regions = sim.owners().len();
    for _ in 0..YEARS {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            let ours = contains(
                text,
                &[
                    "coalition",
                    "Coalition",
                    "League",
                    "league",
                    "Pact",
                    "Accord",
                    "Alliance",
                    "alliance",
                    "Union",
                    "Concord",
                    "Commonwealth",
                    "Hansa",
                    "nuclear",
                    "Great War",
                    "World War",
                    "War of Two Pacts",
                    "War of the Camps",
                    "War of Ashes",
                    "puppet",
                    "betrayed",
                    "separate peace",
                    "conference",
                    "bomb",
                    "Compact",
                    "dependent",
                    "solidarity",
                    "chose sides",
                    "split in two",
                ],
            );
            if !ours {
                continue;
            }
            report.events += 1;
            if print {
                println!("{year:5} {text}");
            }
            if text.contains("began as") || text.contains("swept in") || text.contains("grew into")
            {
                report.world_wars += 1;
                report.first_world_war.get_or_insert(year);
            }
            if contains(text, &["destroyed", "wiped out", "vanished under"]) {
                report.strikes += 1;
            }
        }
        for bloc in changes["blocs"].as_array().unwrap() {
            let id = bloc["id"].as_u64().unwrap();
            assert!(
                !ended.contains_key(&id),
                "seed {seed}, {year}: an ended bloc changed"
            );
            if !bloc["endedYear"].is_null() {
                ended.insert(id, bloc.clone());
            }
            blocs.insert(id, bloc.clone());
        }
        for bloc in blocs.values().filter(|b| b["endedYear"].is_null()) {
            let members: Vec<u64> = bloc["members"]
                .as_array()
                .unwrap()
                .iter()
                .map(|m| m.as_u64().unwrap())
                .collect();
            let mut unique = members.clone();
            unique.sort_unstable();
            unique.dedup();
            assert_eq!(
                unique.len(),
                members.len(),
                "seed {seed}, {year}: repeated member"
            );
            assert!(members.len() >= 2, "seed {seed}, {year}: bloc too small");
            for m in members {
                let civ = &civs[&m];
                // A realm that fell this very year leaves at the next tick.
                let fell = civ["endedYear"].as_i64().is_none_or(|y| y == year);
                assert!(fell, "seed {seed}, {year}: dead member {m}");
            }
        }
        // One alliance and one league at most per realm.
        for kind in [1u64, 3] {
            let mut seen = BTreeMap::new();
            for bloc in blocs
                .values()
                .filter(|b| b["endedYear"].is_null() && b["kind"] == kind)
            {
                for m in bloc["members"].as_array().unwrap() {
                    let other = seen.insert(m.as_u64().unwrap(), bloc["id"].as_u64().unwrap());
                    assert!(
                        other.is_none(),
                        "seed {seed}, {year}: two blocs of kind {kind}"
                    );
                }
            }
        }
        // Puppets never form chains and never answer to the dead.
        for civ in civs.values().filter(|c| c["endedYear"].is_null()) {
            let lord = civ["overlord"].as_u64().unwrap();
            if lord != 0 {
                let boss = &civs[&lord];
                // A lord that fell this very year is let go at the next tick.
                let alive = boss["endedYear"].as_i64().is_none_or(|y| y == year);
                assert!(
                    alive,
                    "seed {seed}, {year}: {} has a dead overlord {lord}",
                    civ["id"]
                );
                assert_eq!(
                    boss["overlord"], 0,
                    "seed {seed}, {year}: chain of overlords"
                );
            }
        }
        if year % 5 == 0 {
            for region in 1..regions {
                let (_, _, state, _) = sim.land(region);
                if state & FALLOUT != 0 {
                    let since = *fallout_since.entry(region).or_insert(year);
                    assert!(year - since <= 152, "seed {seed}: fallout never cleared");
                } else {
                    fallout_since.remove(&region);
                }
            }
        }
        // No war lasts more than 60 years.
        if year % 10 == 0 {
            for id in civs.keys().copied().collect::<Vec<_>>() {
                if !civs[&id]["endedYear"].is_null() {
                    continue;
                }
                let detail: Value = serde_json::from_str(&sim.civ_detail_json(id as u16)).unwrap();
                for relation in detail["relations"].as_array().unwrap() {
                    if relation["status"] == 4 {
                        let note = relation["note"].as_str().unwrap();
                        let years: i64 = note.rsplit("year ").next().unwrap().parse().unwrap_or(0);
                        assert!(years <= 60, "seed {seed}, {year}: war of {years} years");
                    }
                }
            }
        }
    }
    for bloc in blocs.values() {
        report.kinds[bloc["kind"].as_u64().unwrap() as usize] += 1;
    }
    report.coalitions = report.kinds[0];
    report
}

#[test]
fn blocs_keep_their_rules_and_wars_come() {
    let mut worlds_with_war = 0;
    for seed in SEEDS {
        let report = run(seed, false);
        println!(
            "seed {seed}: {} events, {} world wars (first {:?}), {} strikes, blocs {:?}",
            report.events, report.world_wars, report.first_world_war, report.strikes, report.kinds
        );
        assert!(report.strikes <= 8, "seed {seed}: too many strikes");
        assert!(report.world_wars <= 3, "seed {seed}: too many world wars");
        if report.first_world_war.is_some_and(|y| y <= 2300) {
            worlds_with_war += 1;
        }
    }
    assert!(
        worlds_with_war >= 3,
        "only {worlds_with_war} of 5 worlds had a world war by 2300"
    );
}

#[test]
#[ignore = "prints the story of one world"]
fn story() {
    let seed = std::env::var("SEED")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(1);
    run(seed, true);
}
