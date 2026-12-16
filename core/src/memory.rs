//! Ruins, digs, myths that change and one-sided histories.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct MemoryState {}

impl MemoryState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_memory(&mut self) {}

    /// Runs every year.
    pub fn remember(&mut self) {}

    pub fn memory_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    /// How a civ itself tells some of its key events.
    pub fn tellings_of(&self, _civ: u16) -> Vec<crate::contract::Telling> {
        Vec::new()
    }
}
