//! Echoes: the chronicle notes when an affliction or lost capital repeats.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [3, 42, 77];
const DISASTER: u64 = 6;
const POLITICS: u64 = 9;
const WAR: u64 = 0;
const MOST_ECHOES: usize = 60;
const ECHO_GAP: i64 = 60;
const ECHO_COOLDOWN: i64 = 90;

struct Echo {
    year: i64,
    kind: u64,
    text: String,
}

fn is_echo(text: &str) -> bool {
    text.contains("as in ")
}

fn run(seed: u32) -> Vec<Echo> {
    let mut sim = Sim::new(seed);
    let mut echoes = Vec::new();
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            let text = event["text"].as_str().unwrap();
            if is_echo(text) {
                echoes.push(Echo {
                    year: event["year"].as_i64().unwrap(),
                    kind: event["type"].as_u64().unwrap(),
                    text: text.to_owned(),
                });
            }
        }
    }
    echoes
}

/// Reads the earlier year out of "as in 340 CE" or "as in 1,234 BCE".
fn cited_year(text: &str) -> i32 {
    let lower = text.to_ascii_lowercase();
    let start = lower.find("as in ").expect("echo phrase") + "as in ".len();
    let mut tokens = text[start..].split_whitespace();
    let number = tokens.next().expect("number");
    let count: i32 = number
        .chars()
        .filter(|c| c.is_ascii_digit())
        .collect::<String>()
        .parse()
        .expect("year number");
    let era = tokens
        .next()
        .expect("era")
        .trim_matches(|c: char| !c.is_ascii_alphabetic());
    if era == "CE" { count } else { 1 - count }
}

fn check_text(text: &str) {
    assert!(text.chars().count() <= 120, "too long: {text}");
    assert!(text.ends_with('.'), "no period: {text}");
    assert!(!text.contains("**"), "bold markup: {text}");
    assert!(!text.contains("  "), "double space: {text}");
    assert!(!text.contains('—') && !text.contains('–'), "dash: {text}");
    assert!(text.contains("as in "), "no echo phrase: {text}");
    assert!(
        text.contains(" CE") || text.contains(" BCE"),
        "no year: {text}"
    );
    let stars = text.matches('*').count();
    assert!(
        stars >= 2 && stars.is_multiple_of(2),
        "names not marked: {text}"
    );
}

#[test]
fn echoes_repeat_history_in_plain_words() {
    let mut total = 0;
    for seed in SEEDS {
        let echoes = run(seed);
        assert!(!echoes.is_empty(), "seed {seed}: no echoes");
        assert!(
            echoes.len() <= MOST_ECHOES,
            "seed {seed}: {} echoes",
            echoes.len()
        );
        let mut previous: Option<i64> = None;
        for echo in &echoes {
            assert!(
                [DISASTER, POLITICS, WAR].contains(&echo.kind),
                "seed {seed}: unexpected kind {}",
                echo.kind
            );
            check_text(&echo.text);
            let cited = i64::from(cited_year(&echo.text));
            assert!(
                echo.year - cited >= ECHO_GAP,
                "seed {seed}, year {}: cited {cited} is not earlier: {}",
                echo.year,
                echo.text
            );
            if let Some(last) = previous {
                assert!(
                    echo.year - last >= ECHO_COOLDOWN,
                    "seed {seed}: echoes at {last} and {} are too close",
                    echo.year
                );
            }
            previous = Some(echo.year);
        }
        println!("seed {seed}: {} echoes", echoes.len());
        total += echoes.len();
    }
    assert!(total >= 10, "only {total} echoes across three seeds");
}

#[test]
fn echoes_are_deterministic_and_hashed() {
    let (mut a, mut b) = (Sim::new(42), Sim::new(42));
    let (mut texts_a, mut texts_b) = (Vec::new(), Vec::new());
    for tick in 0..3_500 {
        a.tick();
        b.tick();
        let ca: Value = serde_json::from_str(&a.take_changes_json()).unwrap();
        let cb: Value = serde_json::from_str(&b.take_changes_json()).unwrap();
        for (changes, texts) in [(&ca, &mut texts_a), (&cb, &mut texts_b)] {
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                if is_echo(text) {
                    texts.push(text.to_owned());
                }
            }
        }
        if tick % 250 == 249 {
            assert_eq!(
                a.state_hash(),
                b.state_hash(),
                "state hashes differ at year {}",
                a.year()
            );
        }
    }
    assert_eq!(texts_a, texts_b);
    assert!(!texts_a.is_empty(), "no echoes in 3,500 years");
}
