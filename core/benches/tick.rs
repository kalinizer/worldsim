//! 1189: how long a year takes, in the ages that cost the most. No bench framework: plain timing,
//! so it needs no new dependency.
//!
//! cargo bench --manifest-path core/Cargo.toml --bench tick

use std::time::Instant;

use world_sim_core::Sim;

fn main() {
    let mut sim = Sim::new(42);
    let mut last = Instant::now();
    let mut rows = Vec::new();
    for year in 1..=3000u32 {
        sim.tick();
        sim.take_changes_json();
        if year % 500 == 0 {
            let ms = last.elapsed().as_secs_f64() * 1000.0 / 500.0;
            rows.push(format!(
                "years {:>5} to {:>5}: {ms:.2} ms a year",
                sim.year() - 499,
                sim.year()
            ));
            last = Instant::now();
        }
    }
    for row in rows {
        println!("{row}");
    }
}
