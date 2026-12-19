//! 0006: works under construction reach the page with a start and a finish year.

use serde_json::Value;
use world_sim_core::Sim;

#[test]
fn projects_carry_start_and_finish_years() {
    let mut sim = Sim::new(42);
    let mut seen = 0;
    let mut lists = 0;
    for _ in 0..4_000 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        let Some(list) = changes["projects"].as_array() else {
            continue;
        };
        lists += 1;
        for project in list {
            let start = project["startYear"].as_i64().unwrap();
            let finish = project["finishYear"].as_i64().unwrap();
            assert!(finish > start, "{project}");
            assert!(start <= sim.year() as i64, "{project}");
            assert!(project["x"].as_u64().unwrap() < 960 && project["y"].as_u64().unwrap() < 540);
            assert!(!project["name"].as_str().unwrap().is_empty());
            seen += 1;
        }
    }
    assert!(lists > 5, "the list changes now and then: {lists}");
    assert!(seen > 0, "some work was built");
    // Unchanged lists are left out, so a quiet year sends nothing.
    let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
    assert!(changes.get("projects").is_none());
}
