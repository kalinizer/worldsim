//! The land shapes history: rivers wander, harbors silt, seas rise, peaks are named and climbed.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
/// The `why` of every landscape event, so they can be told from the rest.
const WHYS: [&str; 26] = [
    "a flood sent the river to a new bed",
    "the river had moved away",
    "silt gathered at the river mouth",
    "a long dry age shrank the lake",
    "a long dry age emptied the lake",
    "the rains came back",
    "the warm age raised the sea",
    "the cold age lowered the sea",
    "the sea level kept rising",
    "the cold age fed the glaciers",
    "the ice melted as the world warmed",
    "the oasis ran dry",
    "the wells filled again",
    "volcanic ash made the soil rich",
    "hot water came out of the ground",
    "river silt kept filling the harbor",
    "river sand filled the harbor",
    "it had the money for sea walls",
    "cliffs left no place to land",
    "mangrove swamps blocked the shore",
    "steep slopes hid the highland",
    "the sea drowned the land bridge",
    "steep roads kept traders away",
    "fjord harbors hid the ships",
    "mapmakers reached the mountains",
    "climbing gear had come at last",
];

/// Landscape events of one seed: year and text, and every text of the whole run.
fn landscape_events(seed: u32) -> (Vec<(i64, String)>, Vec<String>) {
    let mut sim = Sim::new(seed);
    let mut mine = Vec::new();
    let mut all = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap().to_owned();
            let why = event["why"].as_str().unwrap_or("");
            if WHYS.contains(&why) {
                mine.push((event["year"].as_i64().unwrap(), text.clone()));
            }
            all.push(text);
        }
    }
    (mine, all)
}

#[test]
fn the_land_writes_a_modest_part_of_history() {
    let mut harbors = 0;
    let mut peaks = 0;
    for seed in [42, 7, 99] {
        let (mine, all) = landscape_events(seed);
        println!("seed {seed}: {} landscape events", mine.len());
        assert!(
            (50..=260).contains(&mine.len()),
            "seed {seed}: {}",
            mine.len()
        );
        for (_, text) in &mine {
            assert!(text.chars().count() <= 120 && text.ends_with('.') && !text.contains("  "));
            assert!(!text.contains('\u{2014}'), "em dash in: {text}");
            assert!(text.contains('*'), "no civ named in: {text}");
            harbors += usize::from(text.contains("harbor") || text.contains("port"));
            peaks += usize::from(text.contains("Mount "));
        }
        assert!(all.len() > mine.len());
    }
    assert!(harbors >= 3, "no silting harbors");
    assert!(peaks >= 3, "no named peaks in events");
}

#[test]
fn peaks_are_measured_before_they_are_climbed() {
    for seed in [42, 7] {
        let (mine, _) = landscape_events(seed);
        for (year, text) in &mine {
            if let Some(at) = text.find("Mount ") {
                let name: String = text[at..]
                    .split([',', ' '])
                    .take(2)
                    .collect::<Vec<_>>()
                    .join(" ");
                let climbed = text.contains("Climbers")
                    || text.contains("planted its flag")
                    || text.contains("reached the top");
                if climbed {
                    let measured = mine
                        .iter()
                        .any(|(y, t)| y < year && t.contains(&name) && t.contains("meters"));
                    assert!(measured, "{name} climbed in {year} before it was measured");
                }
            }
        }
    }
}

#[test]
fn the_same_seed_gives_the_same_land() {
    let (a, _) = landscape_events(7);
    let (b, _) = landscape_events(7);
    assert_eq!(a, b);
}
