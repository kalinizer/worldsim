//! Governments, revolutions, elites and the pressures inside a realm.

use crate::{effects::Effect, hash::StateHasher, history::History};

#[derive(Default)]
pub struct PoliticsState {}

impl PoliticsState {
    pub fn hash(&self, _hasher: &mut StateHasher) {}
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_politics(&mut self) {}

    /// Runs every year.
    pub fn govern(&mut self) {}

    pub fn politics_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    /// What this realm struggles with, in a few words each, worst first.
    pub fn troubles_of(&self, _civ: u16) -> Vec<String> {
        Vec::new()
    }
}
