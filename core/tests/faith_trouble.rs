//! 0494, 0501, 0506: heresy trials, prophets of doom and tribal shamans in the story.

use world_sim_core::Sim;

#[test]
fn story_tells_heresies_doom_and_shamans() {
    let (mut heresy, mut doom, mut shamans) = (0, 0, 0);
    for seed in [42, 7, 23] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_500 {
            sim.tick();
            let changes: serde_json::Value =
                serde_json::from_str(&sim.take_changes_json()).unwrap();
            for note in changes["story"]["notes"].as_array().unwrap() {
                let text = note["text"].as_str().unwrap_or("");
                if text.contains("heretic") || text.contains("a heresy") {
                    heresy += 1;
                }
                if text.contains("end of the world")
                    || text.contains("prophets of doom")
                    || text.contains("would end within")
                {
                    doom += 1;
                }
                if text.contains("shaman") {
                    shamans += 1;
                }
            }
        }
    }
    eprintln!("heresy {heresy} doom {doom} shamans {shamans}");
    assert!(heresy >= 1, "no heresy trial told");
    assert!(shamans >= 3 && shamans <= 18, "{shamans} shaman notes");
    assert!((1..=30).contains(&doom), "{doom} doom notes");
}
