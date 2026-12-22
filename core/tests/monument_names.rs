//! 0269: monuments bear the name of the ruler who began them, and a successor who finishes one
//! may rename it after themselves.

use world_sim_core::Sim;

#[test]
fn monuments_carry_rulers_names() {
    let (mut unveiled, mut renamed) = (0, 0);
    for seed in [42, 7, 23, 1234] {
        let mut sim = Sim::new(seed);
        for _ in 0..5_500 {
            sim.tick();
            let changes: serde_json::Value =
                serde_json::from_str(&sim.take_changes_json()).unwrap();
            for e in changes["events"].as_array().unwrap() {
                let text = e["text"].as_str().unwrap_or("");
                if e["why"] == "a new ruler took the credit" {
                    renamed += 1;
                    eprintln!("{}: {text}", e["year"]);
                } else if e["type"] == 7
                    && ["Obelisk of", "Statue of", "Arch of", "Column of"]
                        .iter()
                        .any(|k| text.contains(k))
                {
                    unveiled += 1;
                }
            }
        }
    }
    eprintln!("{unveiled} monuments, {renamed} renamed");
    assert!(unveiled >= 3, "only {unveiled} monuments");
    assert!(renamed >= 1, "no successor renamed a monument");
    assert!(
        renamed <= unveiled + 10,
        "{renamed} renamings against {unveiled} monuments"
    );
}
