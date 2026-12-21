//! 0321, 0322: rulers deep in debt debase the coin; the realm then carries inflation for decades.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn broke_rulers_debase_and_inflation_follows() {
    let mut lines = Vec::new();
    let mut inflated = 0;
    for seed in [42, 7, 1234] {
        let mut sim = Sim::new(seed);
        let mut debased = Vec::new();
        for _ in 0..4_000 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for e in changes["events"].as_array().unwrap() {
                let text = e["text"].as_str().unwrap();
                if text.contains("debased coin")
                    || text.contains("thinner coins")
                    || text.contains("copper into its silver")
                {
                    debased.push(e["civs"][0].as_u64().unwrap() as u16);
                    lines.push(text.to_owned());
                }
            }
            // Right after a debasement the realm shows inflation.
            for &id in &debased {
                let detail: Value =
                    serde_json::from_str(&sim.civ_detail_json(id)).unwrap_or(Value::Null);
                if detail["inflation"].as_f64().unwrap_or(0.0) > 0.3 {
                    inflated += 1;
                }
            }
            debased.clear();
        }
    }
    eprintln!("{} debasements, first: {:?}", lines.len(), lines.first());
    assert!(!lines.is_empty(), "no ruler ever debased the coin");
    assert!(inflated > 0, "debasement left no inflation");
}
