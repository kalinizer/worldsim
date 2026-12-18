//! How the systems push on each other without editing each other's files.
//!
//! Every system has one function per civ (`<system>_effect`) and, if it changes
//! what the land gives, one per region (`<system>_food`). They are combined once
//! a year, at the end of the tick, and the older systems read the result.

use crate::history::History;

/// What one system does to one civ this year.
#[derive(Clone, Copy, Debug)]
pub struct Effect {
    /// Added to the stability the civ drifts towards. 0 is neutral, 0.1 is a lot.
    pub stability: f64,
    /// Added to the taste for war. 0 is neutral.
    pub temper: f64,
    /// The rest multiply. 1 is neutral.
    pub learning: f64,
    pub arms: f64,
    /// How much land can be governed.
    pub governs: f64,
    pub wealth: f64,
}

impl Effect {
    pub const NONE: Effect = Effect {
        stability: 0.0,
        temper: 0.0,
        learning: 1.0,
        arms: 1.0,
        governs: 1.0,
        wealth: 1.0,
    };

    fn and(self, other: Effect) -> Effect {
        Effect {
            stability: self.stability + other.stability,
            temper: self.temper + other.temper,
            learning: self.learning * other.learning,
            arms: self.arms * other.arms,
            governs: self.governs * other.governs,
            wealth: self.wealth * other.wealth,
        }
    }

    /// No pile of effects may push a civ off the scale.
    fn limited(self) -> Effect {
        Effect {
            stability: self.stability.clamp(-0.45, 0.30),
            temper: self.temper.clamp(-0.5, 0.5),
            learning: self.learning.clamp(0.3, 3.0),
            arms: self.arms.clamp(0.3, 4.0),
            governs: self.governs.clamp(0.4, 3.0),
            wealth: self.wealth.clamp(0.2, 5.0),
        }
    }
}

impl History {
    pub fn weigh_effects(&mut self) {
        self.effects.resize(self.civs.len(), Effect::NONE);
        for index in 0..self.alive.len() {
            let id = self.alive[index];
            let effect = [
                self.ages_effect(id),
                self.climate_effect(id),
                self.faith_effect(id),
                self.politics_effect(id),
                self.dynasty_effect(id),
                self.economy_effect(id),
                self.routes_effect(id),
                self.voyages_effect(id),
                self.works_effect(id),
                self.memory_effect(id),
                self.disasters_effect(id),
                self.folk_effect(id),
                self.genius_effect(id),
                self.blocs_effect(id),
                self.warfare_effect(id),
                self.campaigns_effect(id),
                self.nomads_effect(id),
                self.landscape_effect(id),
                self.space_effect(id),
                self.minds_effect(id),
                self.livelihood_effect(id),
                self.envoys_effect(id),
                self.gods_effect(id),
            ]
            .into_iter()
            .fold(Effect::NONE, Effect::and);
            self.effects[id as usize] = effect.limited();
        }
        for region in 1..self.owner.len() as u16 {
            let food = self.climate_food(region)
                * self.economy_food(region)
                * self.works_food(region)
                * self.disasters_food(region)
                * self.blocs_food(region)
                * self.campaigns_food(region)
                * self.livelihood_food(region)
                * self.landscape_food(region)
                * self.gods_food(region);
            self.food[region as usize] = food.clamp(0.05, 4.0);
        }
    }

    pub fn effect(&self, id: u16) -> Effect {
        self.effects
            .get(id as usize)
            .copied()
            .unwrap_or(Effect::NONE)
    }
}
