//! 0409: docs/tech-tree.md matches the discoveries in the core.

use world_sim_core::Sim;

#[test]
fn tech_tree_doc_is_current() {
    let page = Sim::tech_tree_markdown();
    assert!(page.contains("## Ancient Age") && page.contains("keep written records"));
    assert_eq!(
        page.matches(" --> ").count(),
        29,
        "a chain of 30 discoveries"
    );
    let doc = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../docs/tech-tree.md"))
        .unwrap_or_default();
    assert_eq!(doc, page, "run: cargo run --example techgraph");
}
