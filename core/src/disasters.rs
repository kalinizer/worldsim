//! Volcanoes, tsunamis and plagues.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct DisasterState {}

impl DisasterState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_disasters(&mut self) {}

    /// Runs every year.
    pub fn strike(&mut self) {}

    pub fn disasters_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    /// Multiplies what a region gives. 1 is neutral.
    pub fn disasters_food(&self, _region: u16) -> f64 {
        1.0
    }
}
