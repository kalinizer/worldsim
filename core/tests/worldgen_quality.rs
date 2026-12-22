//! The map quality report: deterministic, read-only, and in plausible ranges.

use serde_json::Value;
use world_sim_core::Sim;

fn report(sim: &Sim) -> Value {
    serde_json::from_str(&sim.quality_report()).unwrap()
}

fn seeded(seed: u32) -> Value {
    report(&Sim::new(seed))
}

#[test]
fn reports_are_deterministic_and_do_not_change_history() {
    for seed in [42, 7, 99] {
        let mut a = Sim::new(seed);
        let mut b = Sim::new(seed);
        let start = a.quality_report();
        assert_eq!(start, b.quality_report(), "seed {seed}");
        let hash = a.state_hash();
        assert_eq!(a.quality_report(), start, "seed {seed}");
        assert_eq!(
            a.state_hash(),
            hash,
            "seed {seed}: reading changed the state"
        );
        for _ in 0..25 {
            a.tick();
            b.tick();
        }
        assert_eq!(a.quality_report(), start, "seed {seed}: map report moved");
        assert_eq!(a.state_hash(), b.state_hash(), "seed {seed}");
    }
}

#[test]
fn default_worlds_land_in_plausible_ranges() {
    for seed in 1..=12 {
        let sim = Sim::new(seed);
        let world: Value = serde_json::from_str(&sim.world_json()).unwrap();
        let q = report(&sim);
        println!("seed {seed}: {q}");
        let land_share = q["land_share"].as_f64().unwrap();
        assert!((0.25..=0.45).contains(&land_share), "seed {seed}: {q}");
        let river_cells = q["river_cells"].as_u64().unwrap();
        let river_regions = q["river_regions"].as_u64().unwrap();
        assert!(river_cells >= 300, "seed {seed}: {q}");
        assert!(river_regions >= 12, "seed {seed}: {q}");
        let biome_kinds = q["biome_kinds"].as_u64().unwrap();
        assert!((5..=8).contains(&biome_kinds), "seed {seed}: {q}");
        let biome_spread = q["biome_spread"].as_f64().unwrap();
        assert!((0.3..0.9).contains(&biome_spread), "seed {seed}: {q}");
        let livable_share = q["livable_share"].as_f64().unwrap();
        assert!((0.06..0.5).contains(&livable_share), "seed {seed}: {q}");
        let landmasses = q["landmasses"].as_u64().unwrap();
        assert!(landmasses >= 2, "seed {seed}: {q}");
        let largest = q["largest_landmass_share"].as_f64().unwrap();
        assert!((0.2..=0.9).contains(&largest), "seed {seed}: {q}");
        let regions = q["regions"].as_u64().unwrap();
        assert_eq!(regions, world["regionCount"].as_u64().unwrap());
        assert!((900..4096).contains(&regions), "seed {seed}: {q}");
        let score = q["score"].as_f64().unwrap();
        assert!((60.0..=100.0).contains(&score), "seed {seed}: {q}");
    }
}

#[test]
fn settings_show_up_in_the_report() {
    let low = report(&Sim::with_settings(3, r#"{"land":0.2}"#));
    let high = report(&Sim::with_settings(3, r#"{"land":0.6}"#));
    let low_share = low["land_share"].as_f64().unwrap();
    let high_share = high["land_share"].as_f64().unwrap();
    assert!((0.18..=0.22).contains(&low_share), "{low}");
    assert!((0.56..=0.62).contains(&high_share), "{high}");
    let single = report(&Sim::with_settings(3, r#"{"continents":1}"#));
    assert!(single["landmasses"].as_u64().unwrap() >= 1, "{single}");
    assert!(
        single["largest_landmass_share"].as_f64().unwrap() > 0.5,
        "{single}"
    );
}

#[test]
fn seeds_give_different_maps() {
    let a = seeded(42);
    let b = seeded(43);
    assert_ne!(a, b);
}
