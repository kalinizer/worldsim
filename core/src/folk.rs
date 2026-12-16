//! Peoples and their languages: they drift apart, migrate and rename places.

use crate::{
    contract::Folk, effects::Effect, hash::StateHasher, history::History, records::hash_records,
};

pub struct FolkState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub folks: Vec<Folk>,
}

impl Default for FolkState {
    fn default() -> Self {
        FolkState {
            folks: vec![Folk {
                id: 0,
                name: String::new(),
                language: String::new(),
                parent: 0,
                color: 0,
                founded_year: 0,
                ended_year: Some(0),
            }],
        }
    }
}

impl FolkState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.folks, hasher);
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_folk(&mut self) {}

    /// Runs every year.
    pub fn drift_folks(&mut self) {}

    pub fn folk_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
