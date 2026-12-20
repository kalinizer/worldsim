//! 0774: each decade's statistics count the people killed by sickness.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn the_stats_count_plague_dead() {
    let mut sim = Sim::new(42);
    let (mut dead, mut lines, mut struck) = (0u64, 0, 0);
    for _ in 0..4_000 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for stat in changes["stats"].as_array().unwrap() {
            let n = stat["plagueDead"].as_u64().unwrap();
            dead += n;
            lines += 1;
            struck += usize::from(n > 0);
        }
    }
    assert!(lines > 300, "one line a decade");
    assert!(dead > 0, "no one died of sickness in 4,000 years");
    assert!(struck < lines, "sickness every single decade");
}
