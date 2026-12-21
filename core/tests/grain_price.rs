//! 0364: each realm's price of grain, once per decade, in the realm's detail.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn realms_record_a_grain_price() {
    let mut sim = Sim::new(42);
    for _ in 0..1_500 {
        sim.tick();
        sim.take_changes_json();
    }
    let mut seen = 0;
    for id in 1..400u16 {
        let detail = sim.civ_detail_json(id);
        let Ok(detail) = serde_json::from_str::<Value>(&detail) else {
            continue;
        };
        let Some(prices) = detail["grainPriceHistory"].as_array() else {
            continue;
        };
        let people = detail["populationHistory"].as_array().unwrap();
        assert_eq!(prices.len(), people.len(), "one price per decade");
        for p in prices {
            let p = p.as_u64().unwrap();
            assert!(p == 0 || (10..=999).contains(&p), "{p}");
        }
        if prices.iter().any(|p| p.as_u64().unwrap() > 0) {
            seen += 1;
        }
    }
    assert!(seen >= 3, "only {seen} realms have a grain price");
}
