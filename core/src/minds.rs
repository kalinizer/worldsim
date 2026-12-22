//! What each realm is up to: every dozen years it looks at its neighbors, its land and
//! its own troubles, and settles on a plan. The other systems ask for the plan when they act.
//!
//! It also keeps the lasting feuds between pairs of realms: grudges that feed on border
//! quarrels and wars, cool slowly in quiet years, and flare up again and again.

use std::collections::BTreeMap;

use crate::{
    contract::{biome, event, stage, status},
    diplomacy::pair,
    effects::Effect,
    hash::StateHasher,
    history::{History, pair_key, trace},
};

/// How many lasting feuds can burn at once.
const MOST_RIVALRIES: usize = 4;
/// Heat a feud needs before it can flare.
const FLARE_HEAT: f64 = 0.3;
/// Quiet years between two flares of the same feud.
const FLARE_REST: i32 = 24;
/// Years a feud must have lasted before it may quietly end.
const FEUD_YEARS: i32 = 30;

/// Plans. The numbers are part of the state hash.
pub mod plan {
    pub const NONE: u8 = 0;
    /// Put its own house in order.
    pub const MEND: u8 = 1;
    /// Spread into free land.
    pub const SETTLE: u8 = 2;
    /// Take the land of one neighbor.
    pub const CONQUER: u8 = 3;
    /// Hold out against one neighbor.
    pub const GUARD: u8 = 4;
    pub const TRADE: u8 = 5;
    pub const LEARN: u8 = 6;
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Mind {
    pub plan: u8,
    /// The neighbor the plan is about, or 0.
    pub about: u16,
    /// The neighbor it fears most, or 0, and how much: 1 is an even match.
    pub fears: u16,
    pub fear: f64,
    /// Year of the next good look around.
    until: i32,
}

/// A lasting feud between two realms, keyed by the pair with the lower id first.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Rivalry {
    /// Year the feud began.
    since: i32,
    /// 0 to 1. How hot the grudge runs: fed by wars and border quarrels, cooled by peace.
    heat: f64,
    /// Year of the last flare, and how many there have been.
    flared: i32,
    flares: u16,
}

#[derive(Default)]
pub struct MindsState {
    minds: Vec<Mind>,
    rivalries: BTreeMap<(u16, u16), Rivalry>,
}

impl MindsState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for mind in &self.minds {
            hasher.bytes(&[mind.plan]);
            hasher.u16(mind.about);
            hasher.u16(mind.fears);
            hasher.f64(mind.fear);
            hasher.i32(mind.until);
        }
        for (&(a, b), feud) in &self.rivalries {
            hasher.u16(a);
            hasher.u16(b);
            hasher.i32(feud.since);
            hasher.f64(feud.heat);
            hasher.i32(feud.flared);
            hasher.u16(feud.flares);
        }
    }
}

impl History {
    pub fn mind(&self, id: u16) -> Mind {
        self.minds
            .minds
            .get(id as usize)
            .copied()
            .unwrap_or_default()
    }

    /// Runs every year, before realms deal with each other.
    pub fn make_plans(&mut self) {
        self.minds.minds.resize(self.civs.len(), Mind::default());
        for id in self.realms() {
            let mind = self.mind(id);
            let gone = mind.about != 0 && !self.is_alive(mind.about);
            if gone || self.year >= mind.until {
                self.think(id, gone);
            }
        }
        self.border_incidents();
        self.nurse_rivalries();
    }

    /// How much a shared border rubs two realms the wrong way, 0 to 1.
    /// Long borders and different cultures make for more quarrels.
    pub fn border_friction(&self, a: u16, b: u16) -> f64 {
        let Some(pact) = self.pacts.get(&pair(a, b)) else {
            return 0.0;
        };
        if pact.border == 0 {
            return 0.0;
        }
        let length = (f64::from(pact.border) / 48.0).min(1.0);
        let culture = if self.civ(a).culture == self.civ(b).culture {
            0.35
        } else {
            1.0
        };
        (length * culture).min(1.0)
    }

    /// A few sober words now and then about a border that keeps rubbing.
    fn border_incidents(&mut self) {
        if self.year.rem_euclid(5) != 0 {
            return;
        }
        let keys: Vec<(u16, u16)> = self.pacts.keys().copied().collect();
        for key in keys {
            let Some(pact) = self.pacts.get(&key) else {
                continue;
            };
            if pact.border == 0
                || pact.status == status::WAR
                || !self.is_alive(key.0)
                || !self.is_alive(key.1)
                || self.civ(key.0).stage == stage::TRIBE
                || self.civ(key.1).stage == stage::TRIBE
            {
                continue;
            }
            let focus = pact.focus;
            let friction = self.border_friction(key.0, key.1);
            if friction < 0.25 || !self.dice.minds.chance(0.012 * friction) {
                continue;
            }
            let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
            let place = self.region_name(focus).to_owned();
            let roll = self.dice.minds.below(4);
            let text = match roll {
                0 => format!("*{a}* and *{b}* traded insults along their border."),
                1 => format!("Riders of *{a}* and *{b}* argued over the border near {place}."),
                2 => format!("*{a}* accused *{b}* of grazing cattle across the border."),
                _ => format!("A quarrel over {place} worsened the mood between *{a}* and *{b}*."),
            };
            self.log(event::DIPLOMACY, &[key.0, key.1], focus, false, text);
            self.set_last_why(0, "friction along a shared border");
        }
    }

    /// How hot the lasting feud between two realms runs, 0 when there is none.
    pub fn rivalry_heat(&self, a: u16, b: u16) -> f64 {
        self.minds
            .rivalries
            .get(&pair(a, b))
            .map_or(0.0, |feud| feud.heat)
    }

    /// Feeds old feuds with wars and border quarrels, lets them cool, and ends the ones
    /// whose grudge is spent or whose realms are gone.
    fn nurse_rivalries(&mut self) {
        let keys: Vec<(u16, u16)> = self.minds.rivalries.keys().copied().collect();
        for key in keys {
            let both_alive = self.is_alive(key.0) && self.is_alive(key.1);
            let (touching, at_war, rival) = match self.pacts.get(&key) {
                Some(pact) => (
                    pact.border > 0,
                    pact.status == status::WAR,
                    pact.status == status::RIVAL,
                ),
                None => (false, false, false),
            };
            if !both_alive || (!touching && !at_war) {
                self.minds.rivalries.remove(&key);
                continue;
            }
            let friction = self.border_friction(key.0, key.1);
            let feed = if at_war {
                0.02
            } else if rival {
                0.007
            } else if self.status_between(key.0, key.1) == status::ALLIED {
                // Even an old grudge gives way to a sworn friendship.
                -0.012
            } else {
                0.0
            };
            let feud = self.minds.rivalries.get_mut(&key).expect("feud exists");
            feud.heat = (feud.heat + feed + 0.004 * friction - 0.0018).clamp(0.0, 1.0);
            let (heat, since, flared) = (feud.heat, feud.since, feud.flared);
            if heat < 0.06 && !at_war && !rival && self.year - since >= FEUD_YEARS {
                self.minds.rivalries.remove(&key);
                self.tell_feud_ends(key);
                continue;
            }
            let ready = heat >= FLARE_HEAT && self.year - flared >= FLARE_REST;
            if ready && self.dice.minds.chance(0.0025 + 0.012 * heat) {
                let feud = self.minds.rivalries.get_mut(&key).expect("feud exists");
                feud.flared = self.year;
                feud.flares += 1;
                feud.heat = (feud.heat + 0.04).min(1.0);
                self.tell_feud_flares(key, at_war);
            }
        }
        self.begin_rivalries();
    }

    /// Starts a lasting feud where a quarrel keeps coming back.
    fn begin_rivalries(&mut self) {
        if self.minds.rivalries.len() >= MOST_RIVALRIES {
            return;
        }
        let keys: Vec<(u16, u16)> = self.pacts.keys().copied().collect();
        for key in keys {
            if self.minds.rivalries.len() >= MOST_RIVALRIES {
                break;
            }
            if self.minds.rivalries.contains_key(&key) {
                continue;
            }
            let (border, now, warmth) = match self.pacts.get(&key) {
                Some(pact) => (pact.border, pact.status, pact.warmth),
                None => continue,
            };
            let small =
                self.civ(key.0).stage == stage::TRIBE || self.civ(key.1).stage == stage::TRIBE;
            if border == 0 || small || !self.is_alive(key.0) || !self.is_alive(key.1) {
                continue;
            }
            let friction = self.border_friction(key.0, key.1);
            let recent_war = self.trace_of(trace::WAR, pair_key(key.0, key.1), 40) != 0;
            let quarrel = now == status::WAR
                || recent_war
                || (now == status::RIVAL && warmth < -0.45 && friction > 0.2);
            if !quarrel || !self.dice.minds.chance(0.02 + 0.05 * friction) {
                continue;
            }
            self.minds.rivalries.insert(
                key,
                Rivalry {
                    since: self.year,
                    heat: if now == status::WAR { 0.55 } else { 0.35 },
                    flared: 0,
                    flares: 0,
                },
            );
            self.tell_feud_begins(key);
        }
    }

    /// Announces a new lasting feud.
    fn tell_feud_begins(&mut self, key: (u16, u16)) {
        let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
        let focus = self.pacts[&key].focus;
        let place = self.region_name(focus).to_owned();
        let text = match self.dice.minds.below(3) {
            0 => format!("A quarrel between *{a}* and *{b}* hardened into a lasting feud."),
            1 => format!("*{a}* and *{b}* became bitter rivals, and neither forgot."),
            _ => {
                format!("A border quarrel over {place} turned *{a}* and *{b}* into lasting rivals.")
            }
        };
        self.log_why(
            event::DIPLOMACY,
            &[key.0, key.1],
            focus,
            false,
            text,
            0,
            "a grudge that will not die",
        );
    }

    /// Tells of an old feud flaring up again, in war or on the border.
    fn tell_feud_flares(&mut self, key: (u16, u16), at_war: bool) {
        let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
        let focus = self.pacts[&key].focus;
        let place = self.region_name(focus).to_owned();
        let text = if at_war {
            match self.dice.minds.below(3) {
                0 => format!("*{a}* and *{b}* fed their old feud with another year of war."),
                1 => format!("The war of *{a}* and *{b}* carried their old feud on."),
                _ => format!("Old hatred made *{a}* and *{b}* fight on near {place}."),
            }
        } else {
            match self.dice.minds.below(4) {
                0 => format!("Old rivals *{a}* and *{b}* clashed again at the border."),
                1 => format!("*{a}* and *{b}* traded fresh insults, and the old feud burned on."),
                2 => format!("Riders of *{a}* and *{b}* fought again near {place}."),
                _ => format!("The feud of *{a}* and *{b}* cost more lives around {place}."),
            }
        };
        self.log_why(
            event::DIPLOMACY,
            &[key.0, key.1],
            focus,
            false,
            text,
            0,
            "an old feud flaring up",
        );
    }

    /// Announces that a feud has burned out.
    fn tell_feud_ends(&mut self, key: (u16, u16)) {
        let (a, b) = (self.civ(key.0).name.clone(), self.civ(key.1).name.clone());
        let focus = self.pacts[&key].focus;
        let place = self.region_name(focus).to_owned();
        let text = match self.dice.minds.below(3) {
            0 => format!("The feud of *{a}* and *{b}* cooled at last."),
            1 => format!("Old hatred between *{a}* and *{b}* faded with the years."),
            _ => format!("*{a}* and *{b}* let their old quarrel over {place} rest."),
        };
        self.log_why(
            event::DIPLOMACY,
            &[key.0, key.1],
            focus,
            false,
            text,
            0,
            "the old grudge burned out",
        );
    }

    /// Puts a plan into a ruler's head from outside. See gods/.
    pub fn plant_plan(&mut self, id: u16, plan: u8, about: u16, years: i32) {
        let size = self.minds.minds.len().max(self.civs.len());
        self.minds.minds.resize(size, Mind::default());
        let until = self.year + years;
        let mind = &mut self.minds.minds[id as usize];
        (mind.plan, mind.about, mind.until) = (plan, about, until);
    }

    /// The strength of the friends that would stand by a realm in a war.
    pub fn help_for(&self, id: u16, against: u16) -> f64 {
        self.contacts_of(id)
            .into_iter()
            .filter(|&n| n != against && self.status_between(id, n) == status::ALLIED)
            .filter(|&n| self.status_between(n, against) != status::ALLIED)
            .map(|n| self.strength(n))
            .sum::<f64>()
            * 0.4
    }

    pub fn wars_of(&self, id: u16) -> Vec<u16> {
        self.contacts_of(id)
            .into_iter()
            .filter(|&n| self.status_between(id, n) == status::WAR)
            .collect()
    }

    fn think(&mut self, id: u16, surprised: bool) {
        let before = self.mind(id);
        let mine = self.strength(id).max(1.0);
        let (temper, stability, weariness) = {
            let civ = self.civ(id);
            (civ.temper, civ.stability, civ.weariness)
        };
        let (mut fears, mut fear) = (0, 0.0);
        let (mut prey, mut greed) = (0, 0.0);
        let mut partners = 0;
        for n in self.contacts_of(id) {
            if self.civ(n).stage == stage::TRIBE {
                continue;
            }
            let pact = &self.pacts[&pair(id, n)];
            let (state, warmth, truce) = (pact.status, pact.warmth, self.year < pact.truce);
            let theirs = self.strength(n).max(1.0);
            let hostile = match state {
                status::WAR => 1.3,
                status::ALLIED => 0.0,
                _ => 0.65 - 0.5 * warmth,
            } * if self.mind(n).plan == plan::CONQUER && self.mind(n).about == id {
                1.3
            } else {
                1.0
            };
            let friction = self.border_friction(id, n);
            let danger = hostile * theirs / (mine + self.help_for(id, n)) * (1.0 + 0.18 * friction);
            if danger > fear {
                (fears, fear) = (n, danger);
            }
            if state == status::TRADE {
                partners += 1;
            }
            // Prey is weak, near, alone, and no friend.
            let edge = mine / (theirs + self.help_for(n, id));
            let busy = if self.wars_of(n).is_empty() {
                1.0
            } else {
                1.25
            };
            let bond = match state {
                status::ALLIED => 0.0,
                status::TRADE => 0.45,
                status::RIVAL => 1.35,
                _ => 1.0,
            };
            let want = if truce {
                0.0
            } else {
                (edge - 0.8).clamp(0.0, 1.6)
                    * busy
                    * bond
                    * (0.35 + temper)
                    * (1.0 - 0.4 * warmth)
                    * (1.0 + 0.22 * friction)
            };
            if want > greed {
                (prey, greed) = (n, want);
            }
        }
        let room = self.room_to_grow(id);
        let home_coast = self.world.regions[self.civ(id).home as usize].coast;
        let wary = (0.55 - stability).max(0.0) * 2.4 + (weariness - 0.3).max(0.0) * 1.6;
        let options = [
            (plan::MEND, 0, wary),
            (plan::SETTLE, 0, 0.95 * room),
            (
                plan::CONQUER,
                prey,
                greed
                    * if fear > 1.1 && fears != prey {
                        0.5
                    } else {
                        1.0
                    },
            ),
            (plan::GUARD, fears, 0.62 * fear),
            (
                plan::TRADE,
                0,
                0.24 + 0.1 * f64::from(partners.min(4)) + if home_coast { 0.08 } else { 0.0 },
            ),
            (plan::LEARN, 0, 0.34 + 0.22 * (0.6 - temper).max(0.0)),
        ];
        let mut best = (f64::MIN, plan::NONE, 0);
        for (kind, about, score) in options {
            // A realm does not change its mind for a trifle.
            let habit = if kind == before.plan && about == before.about {
                1.15
            } else {
                1.0
            };
            let score = score * habit * self.dice.minds.range(0.85, 1.15);
            if score > best.0 {
                best = (score, kind, about);
            }
        }
        let until = self.year + self.dice.minds.between(9, 18);
        self.minds.minds[id as usize] = Mind {
            plan: best.1,
            about: best.2,
            fears: if fear > 0.75 { fears } else { 0 },
            fear,
            until,
        };
        if (best.1, best.2) != (before.plan, before.about) && !surprised {
            self.tell_plan(id, best.1, best.2);
        }
    }

    /// How much good free land lies next to a realm, 0 to 1.
    fn room_to_grow(&self, id: u16) -> f64 {
        let mut free = 0.0;
        let own = self.regions_of(id);
        for &region in &own {
            for &n in &self.world.regions[region as usize].neighbors {
                if self.owner[n as usize] == 0 {
                    free += (self.world.regions[n as usize].fertility / 8.0).min(1.0);
                }
            }
        }
        (free / (4.0 + 0.5 * own.len() as f64)).min(1.0)
    }

    fn tell_plan(&mut self, id: u16, kind: u8, about: u16) {
        let grand = self.civ(id).stage >= stage::KINGDOM;
        if !grand || about == 0 || !self.dice.minds.chance(0.22) {
            return;
        }
        let (a, b) = (self.civ(id).name.clone(), self.civ(about).name.clone());
        let focus = self.pacts[&pair(id, about)].focus;
        let place = self.region_name(focus).to_owned();
        let roll = self.dice.minds.below(3);
        let text = match (kind, roll) {
            (plan::CONQUER, 0) => {
                format!("The court of *{a}* began to speak of {place} as its own.")
            }
            (plan::CONQUER, 1) => format!("Spies of *{a}* counted the garrisons of *{b}*."),
            (plan::CONQUER, _) => format!("*{a}* set its eyes on the land of *{b}*."),
            (plan::GUARD, 0) => format!("*{a}* filled its granaries, in fear of *{b}*."),
            (plan::GUARD, 1) => {
                format!("*{a}* sent more men to the border with *{b}* near {place}.")
            }
            (plan::GUARD, _) => format!("Envoys of *{a}* looked for friends against *{b}*."),
            _ => return,
        };
        self.log(event::DIPLOMACY, &[id, about], focus, false, text);
        self.set_last_why(
            0,
            if kind == plan::CONQUER {
                "a court hungry for land"
            } else {
                "fear of a stronger neighbor"
            },
        );
    }

    // ---- What the other systems ask ----

    pub fn minds_effect(&self, id: u16) -> Effect {
        let none = Effect::NONE;
        match self.mind(id).plan {
            plan::MEND => Effect {
                stability: 0.05,
                wealth: 0.96,
                ..none
            },
            plan::CONQUER => Effect {
                arms: 1.06,
                learning: 0.97,
                ..none
            },
            plan::GUARD => Effect {
                arms: 1.08,
                stability: 0.01,
                wealth: 0.97,
                ..none
            },
            plan::TRADE => Effect {
                wealth: 1.07,
                arms: 0.97,
                ..none
            },
            plan::LEARN => Effect {
                learning: 1.06,
                arms: 0.97,
                ..none
            },
            _ => none,
        }
    }

    /// How much likelier the plans of an attacker make a war against this neighbor.
    pub fn will_to_fight(&self, attacker: u16, defender: u16) -> f64 {
        let mind = self.mind(attacker);
        let mut will = match mind.plan {
            plan::CONQUER if mind.about == defender => 2.4,
            plan::CONQUER => 0.8,
            plan::MEND => 0.2,
            plan::NONE => 1.0,
            _ => 0.65,
        };
        // Nobody sane fights on two fronts, or turns its back on a stronger neighbor.
        if !self.wars_of(attacker).is_empty() {
            will *= 0.2;
        }
        if mind.fears != 0 && mind.fears != defender && mind.fear > 1.2 {
            will *= 0.5;
        }
        if !self.wars_of(defender).is_empty() {
            will *= 1.4;
        }
        will * self.gods_will(attacker)
    }

    /// What two realms feel for each other beyond their tempers: a common fear binds,
    /// a plan against the other divides.
    pub fn leaning(&self, a: u16, b: u16) -> f64 {
        let (ours, theirs) = (self.mind(a), self.mind(b));
        let mut aim = 0.0;
        if ours.fears != 0 && ours.fears == theirs.fears {
            aim += 0.34;
        }
        if ours.fears == b || theirs.fears == a {
            aim -= 0.06;
        }
        aim -= 0.12 * self.border_friction(a, b);
        for (mind, other) in [(ours, b), (theirs, a)] {
            match mind.plan {
                plan::CONQUER if mind.about == other => aim -= 0.22,
                plan::TRADE => aim += 0.07,
                plan::GUARD if mind.about != other => aim += 0.08,
                _ => {}
            }
        }
        aim
    }

    /// How much a region is worth taking in a war, 1 to 8.
    pub fn prize(&self, region: u16, loser: u16) -> u32 {
        let town = self.settled[region as usize];
        let rough = self.world.regions[region as usize].biome == biome::MOUNTAIN;
        match () {
            _ if town != 0 && self.civ(loser).capital == town => 7,
            _ if town != 0 => 6,
            _ if rough => 2,
            _ => 4,
        }
    }

    /// How a realm values free land it could claim, around 1.
    pub fn land_taste(&self, id: u16, region: u16) -> f64 {
        let mind = self.mind(id);
        let land = &self.world.regions[region as usize];
        let mut taste = 1.0;
        if mind.plan == plan::TRADE && land.coast {
            taste *= 1.35;
        }
        if land.river {
            taste *= 1.1;
        }
        // Better to be there first.
        let contested = land
            .neighbors
            .iter()
            .any(|&n| self.owner[n as usize] != 0 && self.owner[n as usize] != id);
        if contested {
            taste *= if matches!(mind.plan, plan::GUARD | plan::CONQUER) {
                1.4
            } else {
                1.15
            };
        }
        taste
    }

    /// One line for the panel of a realm.
    pub fn plan_text(&self, id: u16) -> String {
        let civ = self.civ(id);
        if civ.ended.is_some() || civ.stage == stage::TRIBE {
            return String::new();
        }
        let mind = self.mind(id);
        let other = || format!("*{}*", self.civ(mind.about).name);
        match mind.plan {
            plan::MEND => "Puts its own house in order".to_owned(),
            plan::SETTLE => "Spreads into free land".to_owned(),
            plan::CONQUER => format!("Wants the land of {}", other()),
            plan::GUARD => format!("Arms itself in fear of {}", other()),
            plan::TRADE => "Seeks riches through trade".to_owned(),
            plan::LEARN => "Puts learning first".to_owned(),
            _ => String::new(),
        }
    }
}
