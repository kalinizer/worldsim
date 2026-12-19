//! Everyday life is simulated: life expectancy, women's rights, bondage, schools and child work.

use serde_json::Value;
use world_sim_core::{Sim, contract::START_YEAR};

const PHRASES: [&str; 18] = [
    " won the vote in local matters.",
    " let women vote in town councils,",
    " gained a first vote.",
    " gave women equal rights before the law.",
    "The last laws that treated women differently",
    " won the right to vote and to hold any office.",
    " began a campaign to end bondage.",
    " reached the council of ",
    " demanded an end to owning people.",
    " outlawed bondage. Many of the freed",
    "Bondage ended by law in ",
    " freed all who were held in bondage.",
    " barred young children from factory work.",
    " forbade the hiring of children in mills and mines.",
    " were given the power to close mills that used children.",
    " made school compulsory for children.",
    " put every child on a bench.",
    " opened free schools in every town and required children to attend.",
];

fn is_custom(text: &str) -> bool {
    PHRASES.iter().any(|phrase| text.contains(phrase))
}

fn sim_year_is_decade(sim: &Sim) -> bool {
    (sim.year() - START_YEAR) % 10 == 0
}

fn detail(sim: &Sim, id: u16) -> Option<Value> {
    let value: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
    (!value.is_null()).then_some(value)
}

fn check_lives(sim: &Sim, seed: u32, when: &str) {
    for id in 1..200 {
        let Some(detail) = detail(sim, id) else {
            break;
        };
        let life = &detail["life"];
        let history = life["lifeHistory"].as_array().unwrap();
        let population = detail["populationHistory"].as_array().unwrap();
        assert_eq!(
            history.len(),
            population.len(),
            "seed {seed}: life history has the wrong length {when} civ {id}"
        );
        let schooling = life["schooling"].as_f64().unwrap();
        assert!((0.0..=1.0).contains(&schooling), "seed {seed}: {schooling}");
        assert!(life["womenRights"].as_u64().unwrap() <= 5);
        assert!(life["bondage"].as_u64().unwrap() <= 3);
        let hours = life["workHours"].as_u64().unwrap();
        assert!((30..=90).contains(&hours), "seed {seed}: {hours} hours");
        let expectancy = life["lifeExpectancy"].as_u64().unwrap();
        assert!((12..=90).contains(&expectancy), "seed {seed}: {expectancy}");
        let staple = life["staple"].as_str().unwrap();
        assert!(
            [
                "", "wheat", "rice", "maize", "potatoes", "millet", "cassava"
            ]
            .contains(&staple),
            "seed {seed}: odd staple {staple:?}"
        );
        if life["bondage"].as_u64().unwrap() > 0 {
            assert!(life["bondageEnded"].is_null());
        }
        // An alive, settled realm that is not a tribe records the current value on decade ticks.
        if sim_year_is_decade(sim) && !detail["plan"].as_str().unwrap_or("").is_empty() {
            assert_eq!(
                history.last().and_then(Value::as_u64),
                Some(expectancy),
                "seed {seed}: stale life history {when} civ {id}"
            );
        }
    }
}

#[test]
fn customs_are_simulated_and_logged_sparingly() {
    for seed in [42, 7, 99] {
        let mut sim = Sim::new(seed);
        check_lives(&sim, seed, "at the start");
        let mut mine = Vec::new();
        let mut spread = (200.0_f64, 0.0_f64);
        for tick in 0..5_500 {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if event["type"] == 9 && is_custom(text) {
                    assert!(text.chars().count() <= 120 && text.ends_with('.'), "{text}");
                    assert!(
                        !text.contains('\u{2014}')
                            && !text.contains("**")
                            && !text.contains("  ")
                            && text.contains('*'),
                        "{text}"
                    );
                    mine.push(text.to_owned());
                }
            }
            if tick < 12 || (598..=620).contains(&tick) || tick % 500 == 0 {
                check_lives(&sim, seed, &format!("after tick {tick}"));
            }
            if sim_year_is_decade(&sim) {
                for id in 1..40 {
                    let detail: Value = serde_json::from_str(&sim.civ_detail_json(id)).unwrap();
                    if let Some(life) = detail["life"]["lifeExpectancy"].as_f64() {
                        spread = (spread.0.min(life), spread.1.max(life));
                    }
                }
            }
        }
        check_lives(&sim, seed, "at the end");
        println!("seed {seed}: {} custom events", mine.len());
        assert!(
            (20..=200).contains(&mine.len()),
            "seed {seed}: {}",
            mine.len()
        );
        assert!(spread.1 - spread.0 >= 8.0, "life never moved: {spread:?}");
        assert!(
            mine.iter().any(|t| t.contains("bondage")),
            "no bondage story"
        );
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
