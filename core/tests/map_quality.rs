//! 0061: a quality line after generation.

use world_sim_core::Sim;

#[test]
fn every_map_gets_a_quality_line() {
    for seed in [1, 42, 7] {
        let line = Sim::new(seed).map_quality();
        assert!(line.starts_with("land "), "{line}");
        assert!(line.contains("rivers "), "{line}");
        let biomes: u32 = line
            .split(", ")
            .last()
            .and_then(|part| part.split(' ').next())
            .and_then(|n| n.parse().ok())
            .unwrap();
        assert!((3..=8).contains(&biomes), "{line}");
        assert_eq!(line, Sim::new(seed).map_quality(), "same seed, same line");
    }
}
