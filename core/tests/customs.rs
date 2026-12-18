//! Everyday life is simulated: life expectancy, women's rights, bondage, schools and child work.

use serde_json::Value;
use world_sim_core::Sim;

const KEYS: [&str; 7] = [
    "bondage",
    "owning people",
    "women",
    "vote",
    "school",
    "children",
    "equal rights",
];

fn is_custom(text: &str) -> bool {
    KEYS.iter().any(|key| text.contains(key))
}

fn sim_year_is_decade(sim: &Sim) -> bool {
    sim.year() % 10 == 0
}

#[test]
fn customs_are_simulated_and_logged_sparingly() {
    for seed in [42, 7, 99] {
        let mut sim = Sim::new(seed);
        let mut mine = Vec::new();
        let mut spread = (200.0_f64, 0.0_f64);
        for _ in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if event["type"] == 9 && is_custom(text) {
                    assert!(text.chars().count() <= 120 && text.ends_with('.'), "{text}");
                    assert!(!text.contains('\u{2014}') && text.contains('*'), "{text}");
                    mine.push(text.to_owned());
                }
            }
            if sim_year_is_decade(&sim) {
                for id in 1..20 {
                    let detail: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
                    if let Some(life) = detail["life"]["lifeExpectancy"].as_f64() {
                        spread = (spread.0.min(life), spread.1.max(life));
                    }
                }
            }
        }
        println!("seed {seed}: {} custom events", mine.len());
        assert!(
            (5..=400).contains(&mine.len()),
            "seed {seed}: {}",
            mine.len()
        );
        assert!(spread.1 - spread.0 >= 8.0, "life never moved: {spread:?}");
        assert!(
            mine.iter().any(|t| t.contains("bondage")),
            "no bondage story"
        );
        for id in 1..40 {
            let json = sim.civ_detail_json(id);
            let detail: Value = serde_json::from_str(&json).unwrap();
            if detail.is_null() {
                continue;
            }
            let life = &detail["life"];
            assert_eq!(
                life["lifeHistory"].as_array().unwrap().len(),
                detail["populationHistory"].as_array().unwrap().len(),
                "seed {seed} civ {id}"
            );
            assert!((0.0..=1.0).contains(&life["schooling"].as_f64().unwrap()));
            assert!(life["womenRights"].as_u64().unwrap() <= 5);
            assert!(life["bondage"].as_u64().unwrap() <= 3);
            assert!(life["workHours"].as_u64().unwrap() >= 30);
            if life["bondage"].as_u64().unwrap() > 0 {
                assert!(life["bondageEnded"].is_null());
            }
        }
    }
}

#[test]
fn plague_and_famine_years_cost_lives() {
    // Over a long run, the years a realm is sick or hungry have a lower expectancy than its next quiet years.
    let mut sim = Sim::new(42);
    let mut series: Vec<Vec<f64>> = vec![Vec::new(); 40];
    for _ in 0..4_000 {
        sim.tick();
        for (id, row) in series.iter_mut().enumerate().skip(1) {
            let detail: Value = serde_json::from_str(&sim.civ_detail_json(id as u16)).unwrap();
            if let Some(life) = detail["life"]["lifeExpectancy"].as_f64()
                && (detail["trend"] != "falling" || !row.is_empty())
            {
                row.push(life);
            }
        }
    }
    let mut drops = 0;
    for row in &series {
        for pair in row.windows(2) {
            if pair[1] <= pair[0] - 4.0 {
                drops += 1;
            }
        }
    }
    assert!(drops >= 5, "expectancy never fell sharply: {drops}");
}
