//! A dynasty's rulers are exported as text, in order, with years and family links.

use std::collections::BTreeMap;

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 4_000;
const SEEDS: [u32; 3] = [1, 7, 42];

fn id(record: &Value) -> u64 {
    record["id"].as_u64().unwrap()
}

/// Runs a seed and keeps the last word on every civ seen.
fn run(seed: u32, years: u32) -> (Sim, BTreeMap<u64, Value>) {
    let mut sim = Sim::new(seed);
    let mut civs = BTreeMap::new();
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for civ in changes["civs"].as_array().unwrap() {
            civs.insert(id(civ), civ.clone());
        }
    }
    (sim, civs)
}

/// The genealogy with the most family links, among realms alive at the end.
fn most_linked(sim: &Sim, civs: &BTreeMap<u64, Value>) -> (u64, String) {
    let living = civs
        .values()
        .filter(|civ| civ["endedYear"].is_null() && civ["stage"].as_u64().unwrap() > 0);
    let mut best = (0, String::new());
    for civ in living {
        let text = sim.genealogy_text(id(civ) as u16);
        let linked = text.lines().filter(|line| line.contains("Child")).count();
        let best_linked = best.1.lines().filter(|line| line.contains("Child")).count();
        if linked > best_linked {
            best = (id(civ), text);
        }
    }
    best
}

struct Ruler {
    name: String,
    to: Option<i32>,
    link: String,
}

/// Reads the text back and checks every rule of its shape.
fn parse(seed: u32, text: &str) -> (String, Vec<Ruler>) {
    let mut lines = text.lines();
    let title = lines
        .next()
        .unwrap_or_else(|| panic!("seed {seed}: empty genealogy"));
    let realm = title
        .strip_prefix("Genealogy of ")
        .unwrap_or_else(|| panic!("seed {seed}: bad title: {title}"));
    assert!(!realm.is_empty(), "seed {seed}: no realm name");
    let mut rulers: Vec<Ruler> = Vec::new();
    for (index, raw) in lines.enumerate() {
        let at = format!("seed {seed}, line {}: {raw}", index + 1);
        let number = format!("{}. ", index + 1);
        let rest = raw
            .strip_prefix(&number)
            .unwrap_or_else(|| panic!("{at}: rulers out of order"));
        let (name, rest) = rest
            .split_once(", born ")
            .unwrap_or_else(|| panic!("{at}: no birth year"));
        assert!(!name.is_empty(), "{at}: no name");
        let (born, rest) = rest
            .split_once(", ")
            .unwrap_or_else(|| panic!("{at}: no reign"));
        let born: i32 = born
            .parse()
            .unwrap_or_else(|_| panic!("{at}: bad birth year"));
        let (years, link) = rest
            .split_once(". ")
            .unwrap_or_else(|| panic!("{at}: no link"));
        let (from, to) = match years.strip_prefix("ruled ") {
            Some(pair) => {
                let (from, to) = pair.split_once(" to ").expect("bad reign years");
                (
                    from.parse().expect("bad start"),
                    Some(to.parse().expect("bad end")),
                )
            }
            None => (
                years
                    .strip_prefix("ruling since ")
                    .unwrap_or_else(|| panic!("{at}: bad reign: {years}"))
                    .parse()
                    .expect("bad start"),
                None,
            ),
        };
        assert!(born <= from, "{at}: crowned before birth");
        assert!(to.is_none_or(|to| to >= from), "{at}: reign runs backwards");
        if let Some(previous) = rulers.last() {
            assert!(
                previous.to.is_some(),
                "{at}: an ended reign came after an open one"
            );
            assert!(
                from >= previous.to.unwrap(),
                "{at}: reign starts before the one before it ended"
            );
        }
        assert!(link.ends_with('.'), "{at}: link has no full stop");
        if let Some(parent) = link.strip_prefix("Child and heir of ") {
            let parent = parent.trim_end_matches('.');
            assert_eq!(
                rulers.last().map(|earlier| earlier.name.as_str()),
                Some(parent),
                "{at}: the heir does not follow the ruler they inherit from"
            );
        } else if let Some(parent) = link.strip_prefix("Child of ") {
            assert!(!parent.trim_end_matches('.').is_empty(), "{at}: no parent");
        }
        rulers.push(Ruler {
            name: name.to_owned(),
            to,
            link: link.to_owned(),
        });
    }
    assert!(
        rulers.len() >= 2,
        "seed {seed}: only {} rulers",
        rulers.len()
    );
    let last = rulers.last().unwrap();
    assert!(
        last.to.is_none(),
        "seed {seed}: a living realm's last ruler ended"
    );
    (realm.to_owned(), rulers)
}

#[test]
fn genealogy_lists_rulers_in_order_with_links() {
    for seed in SEEDS {
        let (sim, civs) = run(seed, YEARS);
        let (civ, text) = most_linked(&sim, &civs);
        println!("seed {seed}, civ {civ}:\n{text}");
        let (realm, rulers) = parse(seed, &text);
        assert_eq!(realm, civs[&civ]["name"].as_str().unwrap(), "seed {seed}");
        let linked = rulers
            .iter()
            .filter(|r| r.link.starts_with("Child"))
            .count();
        assert!(linked >= 2, "seed {seed}: only {linked} linked rulers");
    }
}

#[test]
fn the_same_seed_gives_the_same_genealogy() {
    let (first, civs) = run(42, 1_500);
    let (civ, text) = most_linked(&first, &civs);
    let (second, _) = run(42, 1_500);
    assert_eq!(text, second.genealogy_text(civ as u16));
    assert!(!text.is_empty());
}

#[test]
fn unknown_realms_have_no_genealogy() {
    let sim = Sim::new(42);
    assert_eq!(sim.genealogy_text(0), "");
    assert_eq!(sim.genealogy_text(60_000), "");
}
