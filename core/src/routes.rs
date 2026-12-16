//! Trade routes between settlements, by caravan, ship, rail, road and air.

use crate::{
    contract::Route, effects::Effect, hash::StateHasher, history::History, records::hash_records,
};

pub struct RouteState {
    /// Indexed by id. Slot 0 is a placeholder.
    pub routes: Vec<Route>,
}

impl Default for RouteState {
    fn default() -> Self {
        RouteState {
            routes: vec![Route {
                id: 0,
                kind: 0,
                from: 0,
                to: 0,
                points: Vec::new(),
                traffic: 0,
                opened_year: 0,
                closed_year: Some(0),
            }],
        }
    }
}

impl RouteState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hash_records(&self.routes, hasher);
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_routes(&mut self) {}

    /// Runs every year.
    pub fn keep_routes(&mut self) {}

    pub fn routes_effect(&self, _civ: u16) -> Effect {
        Effect::NONE
    }
}
