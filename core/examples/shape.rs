//! Prints, once a century, how compact the biggest realms are (1300) and how long the frontier between
//! the steppe and the farmland is (1299).
//!
//! cargo run --release --manifest-path core/Cargo.toml --example shape -- [seed] [years]
//!
//! Compactness: the share of a realm's land borders that face its own land, from 0 (a string of single
//! regions) to near 1 (a round block). Steppe frontier: land borders between a steppe region and a
//! grassland or forest region, counted once each.

use std::collections::BTreeMap;

use world_sim_core::{
    Sim,
    contract::biome::{FOREST, GRASSLAND, STEPPE},
};

fn main() {
    let mut args = std::env::args()
        .skip(1)
        .filter_map(|a| a.parse::<i64>().ok());
    let seed = args.next().unwrap_or(42) as u32;
    let years = args.next().unwrap_or(3000) as u32;
    let mut sim = Sim::new(seed);
    let regions = sim.owners().len();
    let frontier = (1..regions)
        .flat_map(|r| sim.neighbors(r).iter().map(move |&n| (r, n as usize)))
        .filter(|&(r, n)| r < n)
        .filter(|&(r, n)| {
            let (a, b) = (sim.region_biome(r), sim.region_biome(n));
            let sown = |x: u8| x == GRASSLAND || x == FOREST;
            (a == STEPPE && sown(b)) || (b == STEPPE && sown(a))
        })
        .count();
    println!("seed {seed}: steppe-sown frontier {frontier} borders");
    for year in 1..=years {
        sim.tick();
        sim.take_changes_json();
        if year % 100 != 0 {
            continue;
        }
        let owners = sim.owners().to_vec();
        let mut sizes: BTreeMap<u16, (u32, u32, u32)> = BTreeMap::new();
        for r in 1..regions {
            let owner = owners[r];
            if owner == 0 {
                continue;
            }
            let entry = sizes.entry(owner).or_default();
            entry.0 += 1;
            for &n in sim.neighbors(r) {
                if owners[n as usize] == owner {
                    entry.1 += 1;
                } else {
                    entry.2 += 1;
                }
            }
        }
        let mut biggest: Vec<_> = sizes.into_iter().filter(|(_, s)| s.0 >= 5).collect();
        biggest.sort_by_key(|&(id, s)| (std::cmp::Reverse(s.0), id));
        let line: Vec<String> = biggest
            .iter()
            .take(5)
            .map(|&(id, (n, inner, outer))| {
                format!(
                    "#{id} {n} regions {:.2}",
                    f64::from(inner) / f64::from((inner + outer).max(1))
                )
            })
            .collect();
        println!("{:>6}  {}", sim.year(), line.join(" | "));
    }
}
