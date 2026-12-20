//! The story layer tells history without changing it.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 4_000;

/// Notes, chapters, events, arcs, the prologue and the state hash.
type Told = (
    Vec<Value>,
    Vec<Value>,
    Vec<Value>,
    Vec<Value>,
    Option<String>,
    String,
);

/// Runs a world, taking changes every `every` years, and returns everything the story said.
fn story_of(seed: u32, every: u32) -> Told {
    let mut sim = Sim::new(seed);
    let mut notes = Vec::new();
    let mut chapters = Vec::new();
    let mut events = Vec::new();
    let mut arcs = std::collections::BTreeMap::new();
    let mut prologue = None;
    let mut take = |sim: &mut Sim| {
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        let story = &changes["story"];
        if let Some(text) = story["prologue"].as_str() {
            assert!(prologue.is_none(), "prologue sent twice");
            prologue = Some(text.to_owned());
        }
        notes.extend(story["notes"].as_array().unwrap().iter().cloned());
        chapters.extend(story["chapters"].as_array().unwrap().iter().cloned());
        events.extend(changes["events"].as_array().unwrap().iter().cloned());
        for arc in story["arcs"].as_array().unwrap() {
            arcs.insert(arc["id"].as_u64().unwrap(), arc.clone());
        }
    };
    take(&mut sim);
    for year in 1..=YEARS {
        sim.tick();
        if year % every == 0 {
            take(&mut sim);
        }
    }
    take(&mut sim);
    let hash = sim.state_hash();
    (
        notes,
        chapters,
        events,
        arcs.into_values().collect(),
        prologue,
        hash,
    )
}

#[test]
fn the_story_is_told_and_changes_no_history() {
    let (notes, chapters, events, arcs, prologue, hash) = story_of(42, 1);
    let prologue = prologue.expect("a prologue at the start");
    assert!(
        prologue.contains('*'),
        "the prologue names the world: {prologue}"
    );

    // 0832: one chapter per hundred years, each with a title, an era and a summary.
    assert_eq!(chapters.len(), (YEARS / 100) as usize);
    for (i, chapter) in chapters.iter().enumerate() {
        assert_eq!(chapter["index"].as_u64().unwrap(), i as u64 + 1);
        assert!(!chapter["title"].as_str().unwrap().is_empty());
        assert!(!chapter["era"].as_str().unwrap().is_empty());
        assert!(
            chapter["summary"].as_array().unwrap().len() >= 2,
            "{chapter}"
        );
        assert!(chapter["picks"].as_array().unwrap().len() <= 3);
    }
    let late = &chapters[chapters.len() - 1];
    assert!(
        !late["cast"].as_array().unwrap().is_empty(),
        "late chapters have a cast"
    );
    assert_eq!(
        late["picks"].as_array().unwrap().len(),
        3,
        "three people worth following"
    );

    // 0013: every event carries a score.
    for event in &events {
        let score = event["importance"].as_u64().unwrap();
        assert!((1..=100).contains(&score), "{event}");
    }
    let big = events
        .iter()
        .filter(|e| e["importance"].as_u64().unwrap() >= 70)
        .count();
    assert!(
        big * 5 < events.len(),
        "few events are big: {big} of {}",
        events.len()
    );

    // Notes of several kinds: omens, obituaries, prophecies.
    let kinds: std::collections::BTreeSet<u64> =
        notes.iter().map(|n| n["kind"].as_u64().unwrap()).collect();
    for kind in [0, 1, 2] {
        assert!(kinds.contains(&kind), "note kind {kind} missing: {kinds:?}");
    }
    // 0574, 0575: generals who win wars are remembered by name.
    assert!(
        notes
            .iter()
            .any(|n| n["kind"] == 4 && !n["persons"].as_array().unwrap().is_empty()),
        "a general's victory is a legend"
    );
    // 0618: royal houses on great thrones get a motto.
    assert!(
        notes.iter().any(|n| {
            let text = n["text"].as_str().unwrap();
            text.contains("House of") && (text.contains("motto") || text.contains("the words read"))
        }),
        "a royal house has a motto"
    );
    // 0877: great cities get a death notice: founded, greatest, ended.
    assert!(
        notes.iter().any(|n| {
            let text = n["text"].as_str().unwrap();
            n["kind"] == 1 && text.contains("came to its end") && text.contains("ounded")
        }),
        "a great city's end is told"
    );
    for note in &notes {
        let text = note["text"].as_str().unwrap();
        assert!(text.chars().count() <= 280, "{text}");
        assert_eq!(text.matches('*').count() % 2, 0, "names wrapped: {text}");
        assert!(!text.contains("**"), "empty name: {text}");
    }

    // Arcs: titled, dated and ending after they start.
    assert!(arcs.len() >= 5, "only {} arcs", arcs.len());
    let kinds: std::collections::BTreeSet<u64> =
        arcs.iter().map(|a| a["kind"].as_u64().unwrap()).collect();
    assert!(kinds.contains(&0), "war arcs: {kinds:?}");
    for arc in &arcs {
        let start = arc["startYear"].as_i64().unwrap();
        if let Some(end) = arc["endYear"].as_i64() {
            assert!(end >= start, "{arc}");
        }
        assert!(!arc["title"].as_str().unwrap().is_empty());
        assert!(arc["events"].as_array().unwrap().len() <= 8);
    }

    // Taking changes less often tells the same story, and history never changes.
    let (notes_b, chapters_b, _, arcs_b, _, hash_b) = story_of(42, 7);
    assert_eq!(hash, hash_b);
    assert_eq!(notes, notes_b);
    assert_eq!(chapters, chapters_b);
    assert_eq!(arcs, arcs_b);
}

#[test]
fn ties_name_family_and_rivals() {
    let mut sim = Sim::new(7);
    for _ in 0..1_200 {
        sim.tick();
    }
    let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
    let mut found_family = false;
    for person in changes["persons"].as_array().unwrap() {
        let id = person["id"].as_u64().unwrap() as u32;
        let ties: Value = serde_json::from_str(&sim.person_ties_json(id)).unwrap();
        assert_eq!(ties["person"].as_u64().unwrap() as u32, id);
        if !ties["family"].as_array().unwrap().is_empty() {
            found_family = true;
        }
    }
    assert!(found_family, "someone has family");
    assert_eq!(sim.person_ties_json(0), "null");
}
