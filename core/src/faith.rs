//! Religions: they are founded, spread, split into sects and start holy wars.

use crate::{
    contract::Faith, effects::Effect, hash::StateHasher, history::History, records::hash_records,
};

pub struct FaithState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub faiths: Vec<Faith>,
}

impl Default for FaithState {
    fn default() -> Self {
        FaithState {
            faiths: vec![Faith {
                id: 0,
                name: String::new(),
                kind: 0,
                parent: 0,
                color: 0,
                founder: 0,
                holy_region: 0,
                creed: String::new(),
                founded_year: 0,
                ended_year: Some(0),
            }],
        }
    }
}

impl FaithState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.faiths, hasher);
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_faith(&mut self) {}

    /// Runs every year.
    pub fn spread_faiths(&mut self) {}

    pub fn faith_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
