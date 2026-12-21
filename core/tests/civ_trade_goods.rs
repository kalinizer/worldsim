//! 0346: a realm's panel lists what its lands sell and what its partners bring in.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn realms_sell_their_goods_and_buy_what_they_lack() {
    let mut sim = Sim::new(42);
    let mut ids = std::collections::BTreeSet::new();
    for _ in 0..3_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            ids.insert(civ["id"].as_u64().unwrap() as u16);
        }
    }
    let (mut selling, mut buying) = (0, 0);
    for id in ids {
        let detail: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
        if detail.is_null() {
            continue;
        }
        let sells: Vec<&str> = detail["exports"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap())
            .collect();
        let buys: Vec<&str> = detail["imports"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap())
            .collect();
        assert!(sells.len() <= 5 && buys.len() <= 5);
        for good in &buys {
            assert!(
                !sells.contains(good),
                "realm {id} buys {good}, which it sells"
            );
        }
        selling += usize::from(!sells.is_empty());
        buying += usize::from(!buys.is_empty());
    }
    assert!(selling > 5, "realms with goods: {selling}");
    assert!(buying > 0, "realms that import: {buying}");
}
