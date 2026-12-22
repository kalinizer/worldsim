//! 0160: a region's goods for the region panel.

use world_sim_core::Sim;

#[test]
fn regions_list_their_goods() {
    let mut sim = Sim::new(42);
    for _ in 0..200 {
        sim.tick();
    }
    let mut with = 0;
    for region in 1..600u16 {
        let goods: Vec<String> = serde_json::from_str(&sim.region_goods_json(region)).unwrap();
        assert!(goods.len() <= 2, "region {region}: {goods:?}");
        assert!(
            !goods.iter().any(|g| g == "Coal" || g == "Oil"),
            "coal and oil are unknown in year {}",
            sim.year()
        );
        with += usize::from(!goods.is_empty());
    }
    assert!(with > 20, "only {with} regions yield anything");
    assert_eq!(sim.region_goods_json(60_000), "[]");
}
