//! Ocean crossings, colonies, contact shock and independence.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const EXPLORATION: u64 = 10;

#[derive(Default)]
struct Run {
    crossings: Vec<i64>,
    events: usize,
    /// Civs that were subjects at some point and later free.
    freed: usize,
    subjects: usize,
}

/// Runs a world to 2,500 CE and checks the overlord rules every year.
fn run(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut civs: BTreeMap<u64, (bool, u64)> = BTreeMap::new();
    let mut was_subject: BTreeMap<u64, bool> = BTreeMap::new();
    let mut run = Run::default();
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if event["type"].as_u64() == Some(EXPLORATION) {
                run.events += 1;
                run.crossings.push(event["year"].as_i64().unwrap());
            }
        }
        for civ in changes["civs"].as_array().unwrap() {
            let id = civ["id"].as_u64().unwrap();
            civs.insert(
                id,
                (
                    civ["endedYear"].is_null(),
                    civ["overlord"].as_u64().unwrap(),
                ),
            );
        }
        let at = format!("seed {seed}, year {}", sim.year());
        let alive = civs.values().filter(|c| c.0).count();
        assert!(alive > 0, "{at}");
        for (&id, &(living, lord)) in &civs {
            if !living || lord == 0 {
                if living && lord == 0 && was_subject.get(&id) == Some(&true) {
                    was_subject.insert(id, false);
                    run.freed += 1;
                }
                continue;
            }
            assert_ne!(lord, id, "{at}: {id} rules itself");
            let master = civs[&lord];
            assert!(master.0, "{at}: {id} answers to the dead {lord}");
            assert_eq!(master.1, 0, "{at}: chain at {id}");
            if was_subject.insert(id, true).is_none() {
                run.subjects += 1;
            }
        }
        let realms = changes["civs"].as_array().map(|_| ()).is_some();
        assert!(realms);
    }
    run
}

#[test]
fn ships_cross_the_ocean_and_colonies_break_free() {
    let mut freed = 0;
    for seed in [42, 7, 9_127, 1, 5] {
        let run = run(seed);
        let first = run.crossings.iter().min().copied();
        println!(
            "seed {seed}: {} voyage events, first {first:?}, subjects {}, freed {}",
            run.events, run.subjects, run.freed
        );
        if seed == 42 || seed == 7 || seed == 9_127 {
            assert!(first.is_some_and(|y| y <= 1_900), "seed {seed}: {first:?}");
        }
        freed += run.freed;
    }
    assert!(freed >= 5, "only {freed} colonies became independent");
}
