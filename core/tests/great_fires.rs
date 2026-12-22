//! 0249: great fires burn crowded timber cities before the industrial age, now and then.

use world_sim_core::Sim;

const WHY: &str = "crowded timber houses and open hearths";

#[test]
fn timber_cities_burn_now_and_then() {
    let mut total = 0;
    for seed in [42, 7] {
        let mut sim = Sim::new(seed);
        let mut fires = Vec::new();
        for _ in 0..4_000 {
            sim.tick();
            let changes: serde_json::Value =
                serde_json::from_str(&sim.take_changes_json()).unwrap();
            for e in changes["events"].as_array().unwrap() {
                if e["why"] == WHY {
                    let text = e["text"].as_str().unwrap().to_owned();
                    let lower = text.to_lowercase();
                    assert!(lower.contains("fire") || lower.contains("burned"), "{text}");
                    fires.push((e["year"].as_i64().unwrap(), text));
                }
            }
        }
        eprintln!("seed {seed}: {} great fires", fires.len());
        for (year, text) in fires.iter().take(4) {
            eprintln!("  {year}: {text}");
        }
        assert!(
            fires.len() <= 60,
            "seed {seed}: {} fires is too many",
            fires.len()
        );
        total += fires.len();
    }
    assert!(total >= 2, "only {total} great fires in two worlds");
}
