//! The only source of randomness in the simulation.
//!
//! Each system draws from its own ChaCha stream, so an extra roll in one
//! system does not shift the results of the others.

use rand_chacha::ChaCha8Rng;
use rand_core::{Rng as _, SeedableRng};

/// Stream numbers are part of the history: never change or reuse one.
#[derive(Clone, Copy, Debug)]
#[repr(u64)]
pub enum Stream {
    Names = 1,
    Terrain = 2,
    Climate = 3,
    Tribes = 4,
    Realms = 5,
    Diplomacy = 6,
    War = 7,
    Unrest = 8,
    Learning = 9,
    Faith = 10,
    Politics = 11,
    Economy = 12,
    Voyages = 13,
    Works = 14,
    Disasters = 15,
    Folk = 16,
    Blocs = 17,
    Space = 18,
    /// Where coal, iron and oil lie. Rolled once, when the world is made.
    Resources = 19,
    Paths = 20,
    Dynasty = 21,
    Memory = 22,
    Genius = 23,
    Warfare = 24,
    Minds = 25,
    Gods = 26,
    GodNames = 27,
    Campaigns = 28,
    Livelihood = 29,
    Nomads = 30,
    Envoys = 31,
    Landscape = 32,
    Customs = 34,
    Exiles = 35,
    /// 0249: great fires in crowded timber cities.
    Fires = 36,
}

pub struct Rng(ChaCha8Rng);

impl Rng {
    pub fn new(seed: u32, stream: Stream) -> Self {
        let mut inner = ChaCha8Rng::seed_from_u64(u64::from(seed));
        inner.set_stream(stream as u64);
        Self(inner)
    }

    /// A whole number from 0 up to but not including `n`, with no bias.
    ///
    /// Takes `u32` on purpose: `usize` differs between native and WebAssembly.
    pub fn below(&mut self, n: u32) -> u32 {
        assert!(n > 0, "below(0) has no possible result");
        let reject_under = n.wrapping_neg() % n;
        loop {
            let wide = u64::from(self.0.next_u32()) * u64::from(n);
            if wide as u32 >= reject_under {
                return (wide >> 32) as u32;
            }
        }
    }

    /// A whole number from `low` to `high`, both included.
    pub fn between(&mut self, low: i32, high: i32) -> i32 {
        low + self.below((high - low + 1) as u32) as i32
    }

    /// A fraction from 0 up to but not including 1.
    pub fn fraction(&mut self) -> f64 {
        f64::from(self.0.next_u32()) / 4_294_967_296.0
    }

    pub fn pick<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        let len = u32::try_from(items.len()).expect("list too long to pick from");
        &items[self.below(len) as usize]
    }

    /// True with the given probability.
    pub fn chance(&mut self, probability: f64) -> bool {
        self.fraction() < probability
    }

    /// A number from `low` up to but not including `high`.
    pub fn range(&mut self, low: f64, high: f64) -> f64 {
        low + (high - low) * self.fraction()
    }

    /// How far this stream has been read. Part of the simulation state.
    pub fn position(&self) -> u128 {
        self.0.get_word_pos()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_seed_gives_same_numbers() {
        let mut a = Rng::new(42, Stream::Names);
        let mut b = Rng::new(42, Stream::Names);
        for _ in 0..1_000 {
            assert_eq!(a.below(1_000), b.below(1_000));
        }
        assert_eq!(a.position(), b.position());
    }

    #[test]
    fn different_seeds_differ() {
        let mut a = Rng::new(1, Stream::Names);
        let mut b = Rng::new(2, Stream::Names);
        let a: Vec<u32> = (0..8).map(|_| a.below(1_000_000)).collect();
        let b: Vec<u32> = (0..8).map(|_| b.below(1_000_000)).collect();
        assert_ne!(a, b);
    }

    #[test]
    fn below_covers_the_range_evenly() {
        let mut rng = Rng::new(7, Stream::Names);
        let mut counts = [0u32; 6];
        for _ in 0..60_000 {
            counts[rng.below(6) as usize] += 1;
        }
        for count in counts {
            assert!((9_500..=10_500).contains(&count), "{counts:?}");
        }
    }
}
