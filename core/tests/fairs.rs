//! 0362: realms at peace hold fairs in market towns where three trade routes meet.

use world_sim_core::Sim;

#[test]
fn market_towns_hold_fairs() {
    let mut total = 0;
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        let mut told = 0;
        for _ in 0..4_000 {
            sim.tick();
            let changes: serde_json::Value =
                serde_json::from_str(&sim.take_changes_json()).unwrap();
            for e in changes["events"].as_array().unwrap() {
                if e["why"] == "three trade roads met in one market town" {
                    let text = e["text"].as_str().unwrap();
                    assert!(text.contains("fair"), "{text}");
                    if told < 3 {
                        eprintln!("{}: {text}", e["year"]);
                    }
                    told += 1;
                }
            }
        }
        eprintln!("seed {seed}: {told} fairs told");
        assert!(told <= 120, "seed {seed}: {told} fairs flood the story");
        total += told;
    }
    assert!(total >= 2, "only {total} fairs told in two worlds");
}
