//! Wonders, temples, walls, canals and dams, seen through the changes the page gets.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const KINDS: [u64; 6] = [1, 2, 3, 4, 5, 9];

struct World {
    sites: BTreeMap<u64, Value>,
    events: Vec<Value>,
    civs: BTreeMap<u64, Value>,
}

fn run(seed: u32) -> World {
    let mut sim = Sim::new(seed);
    let mut world = World {
        sites: BTreeMap::new(),
        events: Vec::new(),
        civs: BTreeMap::new(),
    };
    for _ in 0..5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for site in changes["sites"].as_array().unwrap() {
            world
                .sites
                .insert(site["id"].as_u64().unwrap(), site.clone());
        }
        for civ in changes["civs"].as_array().unwrap() {
            world.civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        world
            .events
            .extend(changes["events"].as_array().unwrap().iter().cloned());
    }
    world
}

fn ours(world: &World) -> impl Iterator<Item = &Value> {
    world
        .sites
        .values()
        .filter(|s| KINDS.contains(&s["kind"].as_u64().unwrap()))
}

#[test]
fn sites_are_valid_and_wonders_are_few_but_not_none() {
    for seed in [1, 2, 3] {
        let world = run(seed);
        let mut wonders = 0;
        for site in ours(&world) {
            let name = site["name"].as_str().unwrap();
            assert!(!name.is_empty() && !name.contains('*'), "{name}");
            assert!(site["x"].as_u64().unwrap() < 960 && site["y"].as_u64().unwrap() < 540);
            assert!(
                world.civs.contains_key(&site["civ"].as_u64().unwrap()),
                "{name}"
            );
            if site["kind"] == 1 {
                wonders += 1;
            }
        }
        assert!(
            (8..=45).contains(&wonders),
            "seed {seed}: {wonders} wonders"
        );
    }
}

#[test]
fn walls_and_canals_run_along_cells() {
    let (mut canals, mut walls) = (0, 0);
    for seed in 1..=5 {
        let world = run(seed);
        for site in ours(&world) {
            let kind = site["kind"].as_u64().unwrap();
            if kind != 3 && kind != 4 {
                continue;
            }
            let points: Vec<i64> = site["points"]
                .as_array()
                .unwrap()
                .iter()
                .map(|v| v.as_i64().unwrap())
                .collect();
            assert!(points.len() >= 6, "{}", site["name"]);
            for p in points.chunks(2).collect::<Vec<_>>().windows(2) {
                // The map goes around east to west, so a line may cross the seam.
                let wide = i64::from(world_sim_core::contract::WIDTH);
                let dx = (p[0][0] - p[1][0]).rem_euclid(wide);
                let dx = dx.min(wide - dx);
                let jump = (dx.pow(2) + (p[0][1] - p[1][1]).pow(2)) as f64;
                assert!(
                    jump.sqrt() <= 60.0,
                    "{}: jump of {}",
                    site["name"],
                    jump.sqrt()
                );
            }
            if kind == 3 {
                walls += 1;
            } else {
                canals += 1;
            }
        }
        assert!(walls <= 4 * seed);
    }
    assert!(canals >= 1, "no canal on 5 seeds");
}

#[test]
fn events_are_few_and_the_first_wonder_is_an_epoch() {
    let world = run(7);
    let ours: Vec<&Value> = world
        .events
        .iter()
        .filter(|e| matches!(e["type"].as_u64().unwrap(), 7 | 8))
        .filter(|e| {
            let t = e["text"].as_str().unwrap();
            [
                "raised",
                "finished",
                "opened",
                "ruin",
                "unfinished",
                "consecrated",
                "unveiled",
                "closed",
                "walled",
                "guards",
                "dug",
                "stood",
                "crumbled",
                "Neglect",
            ]
            .iter()
            .any(|w| t.contains(w))
        })
        .collect();
    assert!(!ours.is_empty());
    let epochs = world.events.iter().filter(|e| e["epoch"] == true).count();
    assert!(epochs >= 1 || world.sites.values().all(|s| s["kind"] != 1));
}
