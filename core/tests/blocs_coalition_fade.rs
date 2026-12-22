//! Coalitions and alliances fade when their shared threat or need is gone.

use serde_json::Value;
use world_sim_core::Sim;

// A coalition fading is rare (none in seeds 1 to 5 after the 22 Dec great fires, booms and city
// drains moved history), so the test also watches seeds that had them then.
const SEEDS: [u32; 7] = [1, 2, 3, 6, 7, 9, 10];
const YEARS: u32 = 5_500;
const COALITION_FADE: [&str; 3] = ["broke apart.", "no longer a threat, ", "lost its menace, "];
const ALLIANCE_FADE: [&str; 3] = [
    "drifted apart, and ",
    "Old ties wore thin, ",
    "turned to its own affairs.",
];

#[test]
fn blocs_fade_when_their_threat_or_need_is_gone() {
    let mut coalition_fades = 0usize;
    let mut alliance_fades = 0usize;
    for seed in SEEDS {
        let mut sim = Sim::new(seed);
        for _ in 0..YEARS {
            sim.tick();
            let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
            let mut ended = [false; 4];
            for bloc in changes["blocs"].as_array().unwrap() {
                if !bloc["endedYear"].is_null() {
                    let kind = bloc["kind"].as_u64().unwrap() as usize;
                    if kind < ended.len() {
                        ended[kind] = true;
                    }
                }
            }
            for event in changes["events"].as_array().unwrap() {
                let text = event["text"].as_str().unwrap();
                let coalition = COALITION_FADE.iter().any(|marker| text.contains(marker));
                let alliance = ALLIANCE_FADE.iter().any(|marker| text.contains(marker));
                if !coalition && !alliance {
                    continue;
                }
                assert!(
                    !coalition || ended[0],
                    "seed {seed}: coalition fade without a bloc ending: {text}"
                );
                assert!(
                    !alliance || ended[1],
                    "seed {seed}: alliance fade without a bloc ending: {text}"
                );
                assert!(text.chars().count() <= 120 && text.ends_with('.'), "{text}");
                assert!(
                    !text.contains("**")
                        && !text.contains("  ")
                        && !text.contains('\u{2014}')
                        && text.contains('*'),
                    "{text}"
                );
                if coalition {
                    coalition_fades += 1;
                }
                if alliance {
                    alliance_fades += 1;
                }
            }
        }
    }
    println!("coalition fades: {coalition_fades}, alliance fades: {alliance_fades}");
    assert!(coalition_fades > 0, "no coalition ever faded");
}
