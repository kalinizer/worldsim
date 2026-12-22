//! 0331: long peace with busy trade brings golden ages sooner, and the log says why.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn trade_ripens_golden_ages() {
    let (mut trade, mut plain) = (0, 0);
    for seed in [42, 7, 1234] {
        let mut sim = Sim::new(seed);
        for _ in 0..4_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for e in changes["events"].as_array().unwrap() {
                match e["why"].as_str() {
                    Some("a long peace and busy trade with many partners") => trade += 1,
                    Some("peace at home, full granaries and a wise court") => plain += 1,
                    _ => {}
                }
            }
        }
    }
    eprintln!("golden ages from trade {trade}, from peace alone {plain}");
    assert!(trade > 0, "no golden age came from trade");
}
