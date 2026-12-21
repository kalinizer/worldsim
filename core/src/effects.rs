//! How the systems push on each other without editing each other's files.
//!
//! Every system has one function per civ (`<system>_effect`) and, if it changes
//! what the land gives, one per region (`<system>_food`). They are combined once
//! a year, at the end of the tick, and the older systems read the result.

use crate::{
    contract::{event, land_state, stage, status},
    history::History,
};

/// A region needs at least this much food to have a good year.
const GOOD_FOOD: f64 = 0.98;
/// Consecutive good years in a heartland before it counts as a long streak.
const GOOD_STREAK: u32 = 15;
/// The streak at which a realm starts to feel the lift of plenty.
const GOOD_LIFT: u32 = 8;
/// Years between good-year stories for one realm.
const GOOD_QUIET: i32 = 300;
/// Marks that spoil a year on the land.
const BAD_YEAR: u8 = land_state::DROUGHT
    | land_state::PLAGUE
    | land_state::FROZEN
    | land_state::FLOODED
    | land_state::FALLOUT
    | land_state::ASH
    | land_state::REVOLT;
/// High `History::traces` slots, well clear of the event-cause slots in `history::trace`.
/// Storing the streaks there keeps them in the state hash without adding fields elsewhere.
const STREAK_SLOT: u8 = 200;
const TOLD_SLOT: u8 = 201;

const GOOD_LINES: [&str; 4] = [
    "Good years in *{place}* filled the granaries of *{civ}*.",
    "Good years in *{place}* brought plenty and calm to *{civ}*.",
    "Good years in *{place}* blessed the fields and markets of *{civ}*.",
    "A long run of good years made *{civ}* and *{place}* prosperous.",
];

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
        // Food first, so the good-years rule and every effect see this year's land.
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
        self.record_good_years();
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
                self.good_years_effect(id),
            ]
            .into_iter()
            .fold(Effect::NONE, Effect::and);
            self.effects[id as usize] = effect.limited();
        }
    }

    /// Counts consecutive good years in each realm's regions and tells of a heartland's long
    /// run. The streak packs the owner above it so land changing hands starts a fresh count.
    fn record_good_years(&mut self) {
        let year = self.year;
        let stale: Vec<(u8, u32)> = self
            .traces
            .range((TOLD_SLOT, 0)..=(TOLD_SLOT, u32::MAX))
            .map(|(&key, _)| key)
            .filter(|&(_, key)| !self.alive.iter().any(|&id| u32::from(id) == key))
            .collect();
        for key in stale {
            self.traces.remove(&key);
        }
        for region in 1..self.owner.len() as u16 {
            let owner = self.owner[region as usize];
            let good = owner != 0
                && self.is_alive(owner)
                && self.civ(owner).stage > stage::TRIBE
                && self.food[region as usize] >= GOOD_FOOD
                && self.state[region as usize] & BAD_YEAR == 0;
            if !good {
                self.traces.remove(&(STREAK_SLOT, u32::from(region)));
                continue;
            }
            let streak = match self.traces.get(&(STREAK_SLOT, u32::from(region))) {
                Some(&(packed, last)) if last == year && (packed >> 16) as u16 == owner => {
                    (packed & 0xffff).max(1)
                }
                Some(&(packed, last)) if last == year - 1 && (packed >> 16) as u16 == owner => {
                    ((packed & 0xffff) + 1).min(0xffff)
                }
                _ => 1,
            };
            let packed = (u32::from(owner) << 16) | streak;
            self.traces
                .insert((STREAK_SLOT, u32::from(region)), (packed, year));
            if streak != GOOD_STREAK {
                continue;
            }
            let (home, name) = {
                let civ = self.civ(owner);
                (civ.home, civ.name.clone())
            };
            if home != region {
                continue;
            }
            let cooled = match self.traces.get(&(TOLD_SLOT, u32::from(owner))) {
                Some(&(_, last)) => year - last >= GOOD_QUIET,
                None => true,
            };
            if !cooled {
                continue;
            }
            let place = self.region_name(region).to_owned();
            let pick = (year.rem_euclid(GOOD_LINES.len() as i32) as usize + usize::from(owner))
                % GOOD_LINES.len();
            // Long realm and region names can push a line past the event limit. Take the
            // first wording that fits whole, so no name is cut in half.
            let text = (0..GOOD_LINES.len())
                .map(|step| GOOD_LINES[(pick + step) % GOOD_LINES.len()])
                .map(|line| line.replace("{civ}", &name).replace("{place}", &place))
                .find(|text| text.chars().count() <= 120);
            let Some(text) = text else {
                continue;
            };
            let told = self.log_why(
                event::ECONOMY,
                &[owner],
                region,
                false,
                text,
                0,
                "a long run of good years",
            );
            self.traces
                .insert((TOLD_SLOT, u32::from(owner)), (told, year));
        }
    }

    /// A long run of good years in the heartland lifts a realm a little, helping it hold
    /// the calm and wealth that the golden-age check in `genius.rs` looks for.
    fn good_years_effect(&self, civ: u16) -> Effect {
        let state = self.civ(civ);
        if state.stage == stage::TRIBE {
            return Effect::NONE;
        }
        let streak = self.good_streak(state.home);
        if streak < GOOD_LIFT {
            return Effect::NONE;
        }
        let mut lift = (f64::from(streak - GOOD_LIFT) / 24.0).clamp(0.0, 1.0);
        let at_war = self
            .pacts
            .iter()
            .any(|(&(a, b), pact)| pact.status == status::WAR && (a == civ || b == civ));
        if at_war {
            lift *= 0.35;
        }
        Effect {
            stability: 0.04 * lift,
            learning: 1.0 + 0.015 * lift,
            wealth: 1.0 + 0.04 * lift,
            ..Effect::NONE
        }
    }

    fn good_streak(&self, region: u16) -> u32 {
        let owner = self.owner[region as usize];
        if owner == 0 {
            return 0;
        }
        match self.traces.get(&(STREAK_SLOT, u32::from(region))) {
            Some(&(packed, year)) if year == self.year && (packed >> 16) as u16 == owner => {
                packed & 0xffff
            }
            _ => 0,
        }
    }

    pub fn effect(&self, id: u16) -> Effect {
        self.effects
            .get(id as usize)
            .copied()
            .unwrap_or(Effect::NONE)
    }
}
