//! Writes docs/tech-tree.md from the discoveries in the core (0409).
//!
//! cargo run --manifest-path core/Cargo.toml --example techgraph

use world_sim_core::Sim;

fn main() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../docs/tech-tree.md");
    std::fs::write(path, Sim::tech_tree_markdown()).expect("write docs/tech-tree.md");
    println!("wrote {path}");
}
