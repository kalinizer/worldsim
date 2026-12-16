//! Great people, golden ages and dark ages.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct GeniusState {}

impl GeniusState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_genius(&mut self) {}

    /// Runs every year.
    pub fn raise_great_people(&mut self) {}

    pub fn genius_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
