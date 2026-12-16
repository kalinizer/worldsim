//! Resources, wealth, money, industry and crashes.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct EconomyState {}

impl EconomyState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_economy(&mut self) {}

    /// Runs every year.
    pub fn work_and_trade(&mut self) {}

    pub fn economy_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    /// Multiplies what a region gives. 1 is neutral.
    pub fn economy_food(&self, _region: u16) -> f64 {
        1.0
    }

    /// What a region is known for, best first, such as "Iron".
    pub fn goods_of(&self, _region: u16) -> Vec<String> {
        Vec::new()
    }
}
