//! Counts what changes on the map in every 250 years, to see whether history keeps moving.
//!
//! cargo run --release --manifest-path core/Cargo.toml --example pulse -- [seed]

use serde_json::Value;
use world_sim_core::Sim;

fn main() {
    let seed = std::env::args()
        .nth(1)
        .and_then(|arg| arg.parse().ok())
        .unwrap_or(42);
    let mut sim = Sim::new(seed);
    let mut owners = sim.owners().to_vec();
    println!("  from  owned  regions  years-with  biggest  quiet  founded  resized  realms");
    let (mut moved, mut busy, mut most, mut quiet, mut longest) = (0, 0, 0, 0, 0);
    let (mut founded, mut resized) = (0, 0);
    let mut sizes: std::collections::BTreeMap<u64, u64> = std::collections::BTreeMap::new();
    for year in 1..=5_500 {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        let mut seen = false;
        for town in changes["settlements"].as_array().unwrap() {
            let (id, size) = (town["id"].as_u64().unwrap(), town["size"].as_u64().unwrap());
            match sizes.insert(id, size) {
                None => founded += 1,
                Some(before) if before != size => resized += 1,
                _ => continue,
            }
            seen = true;
        }
        let now = sim.owners();
        let count = now.iter().zip(&owners).filter(|(a, b)| a != b).count();
        owners = now.to_vec();
        if count > 0 {
            busy += 1;
            seen = true;
        }
        moved += count;
        most = most.max(count);
        quiet = if seen { 0 } else { quiet + 1 };
        longest = longest.max(quiet);
        if year % 250 == 0 {
            let owned = owners.iter().filter(|&&o| o > 0).count();
            let mut realms: Vec<_> = owners.iter().filter(|&&o| o > 0).collect();
            realms.sort_unstable();
            realms.dedup();
            println!(
                "{:6} {owned:6} {moved:8} {busy:11} {most:8} {longest:6} {founded:8} {resized:8} {:7}",
                year - 3_250,
                realms.len()
            );
            (moved, busy, most, longest, founded, resized) = (0, 0, 0, 0, 0, 0);
        }
    }
}
