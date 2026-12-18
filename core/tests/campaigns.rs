//! How wars are fought: generals, winter, passes, hired swords, pirates and the rest.

use serde_json::Value;
use world_sim_core::Sim;

/// Groups of mechanics and a phrase that only that mechanic writes.
const GROUPS: [(&str, &[&str]); 12] = [
    (
        "generals",
        &[
            "soldier of rare gift",
            "learned to fear the name",
            "to lead its war",
        ],
    ),
    (
        "ground and weather",
        &[
            "held the pass",
            "force the mountains",
            "narrow road at",
            "Winter stopped",
            "Snow closed",
            "hard winter froze",
            "starved before",
            "supply wagons",
            "hunger undid",
            "Gales scattered",
        ],
    ),
    (
        "hired swords",
        &["company for hire", "sold their swords", "hired the"],
    ),
    (
        "guerrillas",
        &[
            "Guerrillas drove",
            "never pacified",
            "would not stay conquered",
        ],
    ),
    (
        "captive rulers",
        &["sold him back", "was ransomed", "to ransom its captive"],
    ),
    (
        "feasts",
        &["middle of a festival", "feast days at", "feasted"],
    ),
    (
        "scorched earth",
        &[
            "burned the fields",
            "poisoned the wells",
            "nothing left to eat",
        ],
    ),
    (
        "veterans",
        &[
            "Veterans of",
            "settled its old soldiers",
            "were given land at",
        ],
    ),
    (
        "conscription",
        &[
            "called up every man",
            "levy of",
            "took the sons of its farmers",
        ],
    ),
    (
        "peace talks",
        &["redrew the borders", "drew a new line", "to a table at"],
    ),
    (
        "sea",
        &[
            "Corsairs",
            "pirates",
            "closed the harbors",
            "off from the sea",
            "treasure fleet",
            "silver ships",
            "raced to build",
            "race for ships",
            "strait",
            "charter",
        ],
    ),
    (
        "giants and proxies",
        &[
            "lived on between",
            "let the other have",
            "to trouble",
            "put *",
        ],
    ),
];

struct Run {
    texts: Vec<String>,
    major: usize,
    hash: String,
}

fn run(seed: u32, years: i32) -> Run {
    let mut sim = Sim::new(seed);
    let mut run = Run {
        texts: Vec::new(),
        major: 0,
        hash: String::new(),
    };
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if GROUPS
                .iter()
                .any(|(_, marks)| marks.iter().any(|m| text.contains(m)))
            {
                run.texts.push(text.to_owned());
                run.major += usize::from(event["major"] == true);
            }
        }
    }
    run.hash = sim.state_hash();
    run
}

#[test]
fn the_same_seed_fights_the_same_wars() {
    assert_eq!(run(5, 900).hash, run(5, 900).hash);
}

#[test]
fn campaigns_leave_a_modest_trail_of_clean_events() {
    let mut seen = [0usize; GROUPS.len()];
    for seed in [42, 7, 99] {
        let run = run(seed, 5_500);
        let n = run.texts.len();
        assert!((30..=400).contains(&n), "seed {seed}: {n} campaign events");
        assert!(run.major <= 40, "seed {seed}: {} major", run.major);
        for text in &run.texts {
            assert!(text.chars().count() <= 120, "too long: {text}");
            assert!(text.ends_with('.'), "no full stop: {text}");
            assert!(!text.contains('\u{2014}') && !text.contains("  "), "{text}");
            assert!(text.matches('*').count() >= 2, "no name: {text}");
        }
        for (i, (_, marks)) in GROUPS.iter().enumerate() {
            seen[i] += run
                .texts
                .iter()
                .filter(|t| marks.iter().any(|m| t.contains(m)))
                .count();
        }
    }
    for (i, (name, _)) in GROUPS.iter().enumerate() {
        assert!(seen[i] > 0, "nothing was told about {name}");
    }
}
