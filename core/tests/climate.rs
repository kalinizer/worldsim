//! Climate: eras, bits, warming and recovery, driven through `Sim`.

use serde_json::Value;
use world_sim_core::Sim;

const YEARS: u32 = 5_500;
const SEEDS: [u32; 3] = [3, 11, 42];

struct Year {
    year: i64,
    temperature: f64,
    era: u64,
    warming: f64,
    people: f64,
    drought_bits: usize,
    flooded: usize,
}

fn run(seed: u32, mut each: impl FnMut(&Sim, &Year, &Value)) {
    let mut sim = Sim::new(seed);
    for _ in 0..YEARS {
        sim.tick();
        let changes: Value = serde_json::from_str(&sim.take_changes_json()).unwrap();
        let climate = &changes["climate"];
        let regions = sim.owners().len();
        let bit = |b: u8| (1..regions).filter(|&r| sim.land(r).2 & b != 0).count();
        let year = Year {
            year: i64::from(sim.year()),
            temperature: climate["temperature"].as_f64().unwrap(),
            era: climate["era"].as_u64().unwrap(),
            warming: climate["warming"].as_f64().unwrap(),
            people: sim.populations().iter().map(|&p| f64::from(p)).sum(),
            drought_bits: bit(1),
            flooded: bit(8),
        };
        each(&sim, &year, &changes);
    }
}

#[test]
fn temperature_stays_in_range_and_eras_last() {
    for seed in SEEDS {
        let (mut era, mut since, mut shortest) = (0, 0, i64::MAX);
        let mut start = 0;
        run(seed, |_, y, _| {
            assert!(
                (-4.0..=7.0).contains(&y.temperature),
                "seed {seed}: {}",
                y.temperature
            );
            if y.era != era {
                if start != 0 {
                    shortest = shortest.min(y.year - since);
                }
                (era, since, start) = (y.era, y.year, 1);
            }
        });
        assert!(
            shortest >= 20,
            "seed {seed}: an era lasted {shortest} years"
        );
    }
}

#[test]
fn nothing_floods_before_industry_and_drought_bits_show() {
    for seed in SEEDS {
        let mut seen_drought = false;
        run(seed, |_, y, _| {
            if y.flooded > 0 {
                assert!(y.year >= 1_700, "seed {seed}: flood in {}", y.year);
            }
            seen_drought |= y.drought_bits > 0;
        });
        assert!(seen_drought, "seed {seed}: no drought bits at all");
    }
}

#[test]
fn industry_warms_the_world() {
    let mut warm = 0;
    for seed in SEEDS {
        let mut at_2400 = 0.0;
        run(seed, |_, y, _| {
            if y.year == 2_400 {
                at_2400 = y.warming;
            }
        });
        println!("seed {seed}: warming {at_2400:.2} in 2400");
        warm += usize::from(at_2400 > 1.0);
    }
    assert_eq!(warm, 3);
}

#[test]
fn people_recover_after_an_ice_age() {
    for seed in 0..12 {
        let (mut low, mut at_start, mut was_ice, mut ended) = (f64::MAX, 0.0, false, 0);
        let mut after = 0.0;
        run(seed, |_, y, _| {
            if y.era == 3 && !was_ice {
                was_ice = true;
                at_start = y.people;
            }
            if was_ice && ended == 0 {
                low = low.min(y.people);
                if y.era != 3 {
                    ended = y.year;
                }
            }
            if ended != 0 && y.year == ended + 400 {
                after = y.people;
            }
        });
        if ended != 0 && after > 0.0 {
            println!(
                "seed {seed}: ice age to {ended}, people {at_start:.0} -> low {low:.0} -> {after:.0}"
            );
            assert!(after > low * 1.1 && after > at_start * 0.9, "seed {seed}");
            return;
        }
    }
    panic!("no ice age found in 12 seeds");
}
