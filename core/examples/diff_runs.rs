//! 1174: runs one seed twice and finds the first year the two runs part ways.
//!
//! The second run takes the changes on a different beat, so anything that leaks from the
//! page's polling into history shows up too. Prints the first year whose state hash differs
//! and the events of that year from both runs, or that the runs agree.
//!
//! ```text
//! cargo run --release --example diff_runs -- 42 5500
//! SETTINGS='{"history":7}' cargo run --release --example diff_runs -- 42 2000
//! ```

use serde_json::Value;
use world_sim_core::Sim;

fn main() {
    let args: Vec<u32> = std::env::args()
        .skip(1)
        .filter_map(|a| a.parse().ok())
        .collect();
    let seed = args.first().copied().unwrap_or(42);
    let years = args.get(1).copied().unwrap_or(2_000);
    let settings = std::env::var("SETTINGS").unwrap_or_default();
    let mut a = Sim::with_settings(seed, &settings);
    let mut b = Sim::with_settings(seed, &settings);
    for year in 1..=years {
        a.tick();
        b.tick();
        let news_a = events(&a.take_changes_json());
        // The second run reads its changes only every seventh year.
        let news_b = if year % 7 == 0 {
            events(&b.take_changes_json())
        } else {
            Vec::new()
        };
        let (ha, hb) = (a.state_hash(), b.state_hash());
        if ha != hb {
            println!("The runs part ways in year {} (tick {year}).", a.year());
            println!("First run, hash {ha}:");
            for text in news_a {
                println!("  {text}");
            }
            println!("Second run, hash {hb}:");
            for text in news_b {
                println!("  {text}");
            }
            std::process::exit(1);
        }
    }
    println!(
        "Seed {seed}: both runs agree for {years} years (last hash {}).",
        a.state_hash()
    );
}

fn events(json: &str) -> Vec<String> {
    let changes: Value = serde_json::from_str(json).expect("the core sends valid JSON");
    changes["events"]
        .as_array()
        .map(|list| {
            list.iter()
                .map(|e| format!("{} {}", e["year"], e["text"].as_str().unwrap_or("")))
                .collect()
        })
        .unwrap_or_default()
}
