//! Ocean crossings, overseas colonies, contact shock and independence.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct VoyageState {}

impl VoyageState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_voyages(&mut self) {}

    /// Runs every year.
    pub fn sail_out(&mut self) {}

    pub fn voyages_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
