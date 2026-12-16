//! The information age and the space age.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct SpaceState {}

impl SpaceState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_space(&mut self) {}

    /// Runs every year.
    pub fn reach_for_space(&mut self) {}

    pub fn space_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
