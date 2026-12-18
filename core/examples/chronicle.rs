//! Prints the history of one world as plain text.
//!
//! cargo run --release --manifest-path core/Cargo.toml --example chronicle -- [seed] [years] [--major]
//! Set SETTINGS to a WorldSettings JSON to try other worlds.

use serde_json::Value;
use world_sim_core::Sim;

/// The event types, in the order of the contract.
const KINDS: [&str; 11] = [
    "war", "found", "diplo", "disc", "fall", "faith", "disaster", "culture", "economy", "politics",
    "explore",
];

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut numbers = args.iter().filter_map(|arg| arg.parse::<u32>().ok());
    let seed = numbers.next().unwrap_or(42);
    let years = numbers.next().unwrap_or(5_500);
    let major_only = args.iter().any(|arg| arg == "--major");
    let mut sim = Sim::with_settings(seed, &std::env::var("SETTINGS").unwrap_or_default());
    for _ in 0..years {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        for event in changes["events"].as_array().unwrap() {
            if major_only && event["major"] != true {
                continue;
            }
            let kind = KINDS[event["type"].as_u64().unwrap() as usize];
            let why = event["why"].as_str().unwrap_or("");
            let because = if why.is_empty() {
                String::new()
            } else {
                format!(
                    "  [{why}{}]",
                    if event["cause"].is_null() {
                        ""
                    } else {
                        ", caused"
                    }
                )
            };
            println!(
                "{:6} {kind:8} {}{because}",
                sim.year(),
                event["text"].as_str().unwrap()
            );
        }
    }
}
