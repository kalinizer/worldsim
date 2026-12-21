//! Prints a quality line for each map seed: land share, rivers and biome spread (0061).
//!
//! cargo run --release --manifest-path core/Cargo.toml --example mapscore -- [seed...]
//! Set SETTINGS to a WorldSettings JSON to try other worlds.

use world_sim_core::Sim;

fn main() {
    let mut seeds: Vec<u32> = std::env::args()
        .skip(1)
        .filter_map(|a| a.parse().ok())
        .collect();
    if seeds.is_empty() {
        seeds = (1..=10).collect();
    }
    let settings = std::env::var("SETTINGS").unwrap_or_default();
    for seed in seeds {
        println!(
            "{seed:>10}  {}",
            Sim::with_settings(seed, &settings).map_quality()
        );
    }
}
