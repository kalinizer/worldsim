//! Coalitions, alliances, unions, world wars and nuclear weapons.

use crate::{
    contract::Bloc, effects::Effect, hash::StateHasher, history::History, records::hash_records,
};

pub struct BlocState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub blocs: Vec<Bloc>,
}

impl Default for BlocState {
    fn default() -> Self {
        BlocState {
            blocs: vec![Bloc {
                id: 0,
                name: String::new(),
                kind: 0,
                members: Vec::new(),
                founded_year: 0,
                ended_year: Some(0),
            }],
        }
    }
}

impl BlocState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.blocs, hasher);
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_blocs(&mut self) {}

    /// Runs every year.
    pub fn bind_blocs(&mut self) {}

    pub fn blocs_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }

    /// Multiplies what a region gives. 1 is neutral.
    pub fn blocs_food(&self, _region: u16) -> f64 {
        1.0
    }
}
