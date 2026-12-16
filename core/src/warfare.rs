//! Military eras, from spears to drones.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct WarfareState {}

impl WarfareState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_warfare(&mut self) {}

    /// Runs every year.
    pub fn arm_realms(&mut self) {}

    pub fn warfare_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
