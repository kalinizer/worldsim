//! The space age: pads, satellites, the race, the colonies and the information age.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const SEEDS: [u32; 4] = [42, 7, 11, 100];
const PAD: u64 = 10;
const SATELLITE: u64 = 11;
const STATION: u64 = 12;
const MOON_BASE: u64 = 13;
const MARS: u64 = 14;
const SHIP: u64 = 15;

struct Run {
    /// First year each site kind was built.
    first: BTreeMap<u64, i64>,
    mars_at_end: bool,
    pads: usize,
    satellites: usize,
    most_standing: usize,
    sites_with_dead_civ: Vec<String>,
    early: Option<i64>,
}

fn run(seed: u32) -> Run {
    let mut sim = Sim::new(seed);
    let mut civs: BTreeMap<u64, Value> = BTreeMap::new();
    let mut sites: BTreeMap<u64, Value> = BTreeMap::new();
    let mut run = Run {
        first: BTreeMap::new(),
        mars_at_end: false,
        pads: 0,
        satellites: 0,
        most_standing: 0,
        sites_with_dead_civ: Vec::new(),
        early: None,
    };
    let mut reached_five = false;
    for _ in 0..5_500 {
        sim.tick();
        let year = i64::from(sim.year());
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            reached_five |= civ["age"].as_u64().unwrap() >= 5;
            civs.insert(civ["id"].as_u64().unwrap(), civ.clone());
        }
        for site in changes["sites"].as_array().unwrap() {
            let (id, kind) = (site["id"].as_u64().unwrap(), site["kind"].as_u64().unwrap());
            if kind >= PAD {
                if !reached_five && run.early.is_none() {
                    run.early = Some(year);
                }
                run.first.entry(kind).or_insert(year);
            }
            sites.insert(id, site.clone());
        }
        let mut standing = 0;
        for site in sites.values() {
            let kind = site["kind"].as_u64().unwrap();
            if kind < PAD || !site["endedYear"].is_null() {
                continue;
            }
            standing += usize::from(kind == SATELLITE);
            let civ = &civs[&site["civ"].as_u64().unwrap()];
            // A realm that falls late in a tick is mended in the next one.
            if civ["endedYear"].as_i64().is_some_and(|ended| ended < year) {
                run.sites_with_dead_civ
                    .push(format!("{year}: {}", site["name"]));
            }
        }
        run.most_standing = run.most_standing.max(standing);
    }
    let of = |kind: u64| sites.values().filter(|s| s["kind"] == kind).count();
    run.pads = of(PAD);
    run.satellites = of(SATELLITE);
    run.mars_at_end = of(MARS) > 0;
    run
}

#[test]
fn space_follows_the_rules() {
    let mut with_mars = 0;
    for seed in SEEDS {
        let r = run(seed);
        eprintln!(
            "seed {seed}: first {:?}, pads {}, satellites {}, standing at most {}",
            r.first, r.pads, r.satellites, r.most_standing
        );
        assert!(
            r.early.is_none(),
            "seed {seed}: space before the modern age"
        );
        assert!(
            r.sites_with_dead_civ.is_empty(),
            "seed {seed}: {:?}",
            r.sites_with_dead_civ
        );
        assert!((1..=8).contains(&r.pads), "seed {seed}: {} pads", r.pads);
        assert!(
            r.satellites <= 25,
            "seed {seed}: {} satellites",
            r.satellites
        );
        assert!(r.most_standing <= 30, "seed {seed}");
        let order = [SATELLITE, MOON_BASE, MARS, SHIP];
        let years: Vec<i64> = order
            .iter()
            .filter_map(|k| r.first.get(k).copied())
            .collect();
        let present = order.iter().filter(|k| r.first.contains_key(k)).count();
        // A later step never exists without the earlier ones.
        assert!(
            years.windows(2).all(|w| w[0] <= w[1]),
            "seed {seed}: {years:?}"
        );
        assert!(
            present == 0 || r.first.contains_key(&SATELLITE),
            "seed {seed}"
        );
        if r.first.contains_key(&MARS) {
            assert!(
                r.first.contains_key(&MOON_BASE) && r.first.contains_key(&STATION),
                "seed {seed}"
            );
        }
        with_mars += usize::from(r.mars_at_end);
    }
    assert!(with_mars >= 2, "only {with_mars} of 4 worlds reached Mars");
}

#[test]
fn space_is_repeatable() {
    let hash = |seed| {
        let mut sim = Sim::new(seed);
        for _ in 0..2_400 {
            sim.tick();
        }
        sim.state_hash()
    };
    assert_eq!(hash(42), hash(42));
}
