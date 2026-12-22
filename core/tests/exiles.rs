//! Heirs of fallen houses flee abroad, and some come back with a foreign army.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const WON: &str = "the war of return was won";
const FLED: &str = "the realm of their house had fallen";
const MARCHED: &str = "to put the exiled heir back on the throne";

#[derive(Default)]
struct Seen {
    fled: u32,
    marched: u32,
    restored: u32,
    crowned: u32,
}

fn watch(seed: u32, years: u32) -> Seen {
    let mut sim = Sim::new(seed);
    let mut seen = Seen::default();
    let mut whys: BTreeMap<u64, String> = BTreeMap::new();
    let mut rulers: BTreeMap<u64, u64> = BTreeMap::new();
    let mut names: BTreeMap<u64, String> = BTreeMap::new();
    // Restored realms waiting for their crown: civ id and the text that names the heir.
    let mut waiting: Vec<(u64, String, i32)> = Vec::new();
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for person in changes["persons"].as_array().unwrap() {
            let id = person["id"].as_u64().unwrap();
            let name = person["name"].as_str().unwrap();
            names.insert(id, name.to_owned());
        }
        for civ in changes["civs"].as_array().unwrap() {
            if let Some(ruler) = civ["ruler"].as_u64() {
                rulers.insert(civ["id"].as_u64().unwrap(), ruler);
            }
        }
        for event in changes["events"].as_array().unwrap() {
            let id = event["id"].as_u64().unwrap();
            let why = event["why"].as_str().unwrap_or("").to_owned();
            let cause = event["cause"].as_u64().unwrap_or(0);
            match why.as_str() {
                FLED => seen.fled += 1,
                MARCHED => {
                    seen.marched += 1;
                    assert_eq!(
                        whys.get(&cause).map(String::as_str),
                        Some(FLED),
                        "seed {seed}: a march should point back to the flight"
                    );
                }
                WON => {
                    seen.restored += 1;
                    assert_eq!(
                        whys.get(&cause).map(String::as_str),
                        Some(MARCHED),
                        "seed {seed}: a restoration should point back to the march"
                    );
                    let civ = event["civs"][0].as_u64().unwrap();
                    let text = event["text"].as_str().unwrap().to_owned();
                    waiting.push((civ, text, sim.year()));
                }
                _ => {}
            }
            whys.insert(id, why);
        }
        waiting.retain(|(civ, text, year)| {
            let Some(name) = rulers.get(civ).and_then(|ruler| names.get(ruler)) else {
                assert!(
                    sim.year() - year < 3,
                    "seed {seed}: restored realm got no ruler"
                );
                return true;
            };
            assert!(
                text.contains(name.as_str()),
                "seed {seed}: the restored realm should be ruled by the heir, not {name}: {text}"
            );
            seen.crowned += 1;
            false
        });
    }
    seen
}

#[test]
fn heirs_flee_march_and_sometimes_win_their_thrones_back() {
    let (mut fled, mut marched, mut restored, mut crowned) = (0, 0, 0, 0);
    // A restoration is rare (about one world in five), so the test watches six worlds. Every
    // change to history moves which worlds have one; on 22 Dec seeds 3, 777 and 2024 held the
    // marches after schooling and the faith brake moved 42 and 7 off theirs.
    for seed in [3, 777, 2024, 23, 1234, 7] {
        let seen = watch(seed, 5_500);
        eprintln!(
            "seed {seed}: fled {} marched {} restored {}",
            seen.fled, seen.marched, seen.restored
        );
        fled += seen.fled;
        marched += seen.marched;
        restored += seen.restored;
        crowned += seen.crowned;
    }
    assert!(fled >= 4, "only {fled} heirs fled");
    assert!(marched >= 2, "only {marched} marches of return");
    assert!(restored >= 1, "no realm was restored");
    assert_eq!(
        crowned, restored,
        "every restored realm should crown its heir"
    );
}

#[test]
fn exiles_are_rare() {
    let seen = watch(42, 5_500);
    assert!(seen.fled <= 12, "{} heirs fled in one world", seen.fled);
}
