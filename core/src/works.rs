//! Wonders, temples, great walls, canals and dams.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct WorkState {}

impl WorkState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_works(&mut self) {}

    /// Runs every year.
    pub fn build_works(&mut self) {}

    pub fn works_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    /// Multiplies what a region gives. 1 is neutral.
    pub fn works_food(&self, _region: u16) -> f64 {
        1.0
    }
}
