//! Envoys, treaties and quarrels: each thread writes its own kind of event, the text follows
//! the rules, and the whole of it stays a modest part of the log.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
/// The reason each thread gives for its events, which no other system uses.
const WHYS: [(&str, &str); 24] = [
    ("embassy", "each wanted to hear news early"),
    ("warning", "the ambassador heard the plans in time"),
    ("insult", "a quarrel at the royal courts"),
    ("hostage", "a pledge to keep the peace"),
    ("ward", "the new ruler grew up at that court"),
    ("secret", "an old secret pact came out"),
    ("deal", "profit for both sides"),
    ("neutral", "a weak realm between strong ones"),
    ("council", "the powers wanted a table for quarrels"),
    ("vote", "a small state sold its vote"),
    ("spy", "its spy was caught at the court"),
    ("exchange", "trade made them curious about each other"),
    ("recognize", "it hoped for a friend and spited the parent"),
    ("dispute", "two peoples, two names for one land"),
    ("village", "the treaty line ran through a village"),
    ("prize", "the war ended without a clear winner"),
    ("marriage", "a royal marriage went wrong"),
    ("hotline", "both held the bomb and feared a mistake"),
    ("summit", "rivals met on neutral ground"),
    ("bought", "the seller needed money more than land"),
    ("lease", "rent and a strong friend in return"),
    ("apology", "an old war that neither had forgotten"),
    ("friend", "both courts changed and the friendship stayed"),
    ("sanction", "its attack on"),
];

struct Tally {
    kinds: BTreeMap<&'static str, usize>,
    mine: usize,
    all: usize,
    texts: Vec<String>,
}

fn tally(seed: u32) -> Tally {
    let mut sim = Sim::new(seed);
    let mut t = Tally {
        kinds: BTreeMap::new(),
        mine: 0,
        all: 0,
        texts: Vec::new(),
    };
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            t.all += 1;
            let why = event["why"].as_str().unwrap_or("");
            if let Some((name, _)) = WHYS.iter().find(|(_, w)| why.starts_with(w)) {
                *t.kinds.entry(name).or_default() += 1;
                t.mine += 1;
                t.texts.push(event["text"].as_str().unwrap().to_owned());
            }
        }
    }
    t
}

#[test]
fn realms_deal_with_each_other_in_many_ways() {
    let mut seen: BTreeMap<&str, usize> = BTreeMap::new();
    for seed in [42, 7, 99] {
        let t = tally(seed);
        println!("seed {seed}: {} of {} events, {:?}", t.mine, t.all, t.kinds);
        assert!(t.mine >= 60, "seed {seed}: only {} events", t.mine);
        assert!(t.mine <= 450, "seed {seed}: {} events", t.mine);
        for (kind, count) in t.kinds {
            *seen.entry(kind).or_default() += count;
        }
        for text in &t.texts {
            assert!(text.chars().count() <= 120 && text.ends_with('.'), "{text}");
            assert!(!text.contains("  ") && !text.contains('\u{2014}'), "{text}");
        }
    }
    println!("{seen:?}");
    assert!(seen.len() >= 18, "only {} kinds: {seen:?}", seen.len());
}

#[test]
fn the_same_seed_gives_the_same_dealings() {
    let (a, b) = (tally(7), tally(7));
    assert_eq!(a.kinds, b.kinds);
    assert_eq!(a.texts, b.texts);
}
