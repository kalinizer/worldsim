//! Rulers, their families, royal marriages and succession wars.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct DynastyState {}

impl DynastyState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_dynasty(&mut self) {}

    /// Runs every year.
    pub fn follow_dynasties(&mut self) {}

    pub fn dynasty_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
