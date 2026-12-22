//! Governments, revolutions, elites and the pressures inside a realm.
//!
//! After structural-demographic theory (Turchin): a realm builds up pressure
//! from too many hungry people, too many nobles for too few posts, a widening
//! gap between rich and poor and a ruler who has lost the people's trust. When
//! the pressure stays high long enough, something gives: a reform if the
//! rulers are wise, a revolution if not.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    contract::{age, event, government as gov, land_state, size, stage},
    effects::Effect,
    hash::StateHasher,
    history::{History, trace},
};

/// Years a realm is left alone after a revolution or a reform.
const COOLDOWN: i32 = 25;
/// How often the land is counted for hunger, in years.
const COUNT_EVERY: i32 = 3;

/// The pressures inside one realm.
#[derive(Clone, Debug)]
struct Inner {
    /// Nobles against posts, 0 to 1.5. Grows in peace and wealth.
    elites: f64,
    /// 0 to 1: how full the land is, and how often it is dry.
    hunger: f64,
    /// 0 to 1: the gap between rich and poor.
    inequality: f64,
    /// 0 to 1: how far the people trust their rulers.
    legitimacy: f64,
    /// Left over from a recent upheaval, fades by itself.
    turmoil: f64,
    /// Last revolution or reform.
    last_change: i32,
    /// Since when the government has been this kind.
    since: i32,
    /// People over what the land feeds, counted every few years.
    fullness: f64,
    /// Share of the realm's land in drought.
    dry: f64,
    /// A secret police that quiets unrest at a cost to trust.
    police: bool,
}

impl Inner {
    fn new(year: i32) -> Inner {
        Inner {
            elites: 0.3,
            hunger: 0.2,
            inequality: 0.2,
            legitimacy: 0.8,
            turmoil: 0.0,
            last_change: year - COOLDOWN,
            since: year,
            fullness: 0.4,
            dry: 0.0,
            police: false,
        }
    }

    /// One number for how close the realm is to breaking, about 0.5 to 2.5.
    fn pressure(&self, government: u8) -> f64 {
        let (hunger, elites, gap, faith) = match government {
            gov::EMPIRE | gov::MONARCHY | gov::CHIEFDOM => (0.9, 0.9, 0.5, 1.0),
            gov::REPUBLIC => (0.8, 0.6, 0.8, 1.0),
            gov::DEMOCRACY => (0.7, 0.4, 0.8, 1.2),
            gov::DICTATORSHIP => (0.9, 0.5, 0.4, 1.4),
            _ => (0.7, 0.5, 0.5, 1.2),
        };
        let pressure = hunger * self.hunger
            + elites * (self.elites - 0.6).max(0.0)
            + gap * self.inequality
            + faith * (1.0 - self.legitimacy);
        if self.police {
            (pressure - 0.12).max(0.0)
        } else {
            pressure
        }
    }
}

/// A revolt in the streets of one region, until a given year.
#[derive(Clone, Copy, Debug)]
struct Revolt {
    region: u16,
    until: i32,
}

/// Why a realm broke, which decides how the chronicle tells it.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Cause {
    Hunger,
    Nobles,
    Army,
    People,
}

#[derive(Default)]
pub struct PoliticsState {
    inner: BTreeMap<u16, Inner>,
    revolts: Vec<Revolt>,
    /// Neighbors that may catch a revolution: (civ, year it spreads).
    catching: Vec<(u16, i32, u16)>,
    first_republic: bool,
    first_democracy: bool,
}

impl PoliticsState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.u32(self.inner.len() as u32);
        for (&id, inner) in &self.inner {
            hasher.u16(id);
            for value in [
                inner.elites,
                inner.hunger,
                inner.inequality,
                inner.legitimacy,
                inner.turmoil,
                inner.fullness,
                inner.dry,
            ] {
                hasher.f64(value);
            }
            hasher.i32(inner.last_change);
            hasher.i32(inner.since);
            hasher.u16(u16::from(inner.police));
        }
        hasher.u32(self.revolts.len() as u32);
        for revolt in &self.revolts {
            hasher.u16(revolt.region);
            hasher.i32(revolt.until);
        }
        hasher.u32(self.catching.len() as u32);
        for &(civ, year, from) in &self.catching {
            hasher.u16(civ);
            hasher.i32(year);
            hasher.u16(from);
        }
        hasher.u16(u16::from(self.first_republic));
        hasher.u16(u16::from(self.first_democracy));
    }
}

/// How fast things move: a full rise and fall takes 150 to 300 years early
/// on and a third of that in the modern ages.
fn pace(age: u8) -> f64 {
    match age {
        0..=1 => 1.0,
        2 => 1.2,
        3 => 1.6,
        4 => 2.2,
        5 => 2.6,
        _ => 3.0,
    }
}

fn government_name(government: u8) -> &'static str {
    match government {
        gov::CHIEFDOM => "chiefdom",
        gov::MONARCHY => "monarchy",
        gov::REPUBLIC => "republic",
        gov::EMPIRE => "empire",
        gov::DEMOCRACY => "democracy",
        gov::DICTATORSHIP => "dictatorship",
        _ => "theocracy",
    }
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_politics(&mut self) {}

    /// Runs every year.
    pub fn govern(&mut self) {
        self.end_revolts();
        let realms = self.realms();
        self.politics.inner.retain(|id, _| realms.contains(id));
        if self.year % COUNT_EVERY == 0 {
            self.count_hunger(&realms);
        }
        for &id in &realms {
            self.fit_government(id);
            self.move_pressures(id);
        }
        self.catch_revolutions();
        for &id in &realms {
            if self.is_alive(id) {
                self.reach_crisis(id);
            }
        }
        for &id in &realms {
            if self.is_alive(id) {
                self.drift_government(id);
            }
        }
        for &id in &realms {
            if self.is_alive(id) {
                self.keep_secret_police(id);
            }
        }
    }

    /// Clears revolt bits whose time is up.
    fn end_revolts(&mut self) {
        let year = self.year;
        let (over, going): (Vec<Revolt>, Vec<Revolt>) = std::mem::take(&mut self.politics.revolts)
            .into_iter()
            .partition(|revolt| revolt.until <= year);
        for revolt in over {
            if !going.iter().any(|other| other.region == revolt.region) {
                self.set_state(revolt.region, land_state::REVOLT, false);
            }
        }
        self.politics.revolts = going;
    }

    /// People against what the land feeds, and the share of dry land, per realm.
    fn count_hunger(&mut self, realms: &[u16]) {
        let mut people = vec![0.0_f64; self.civs.len()];
        let mut room = vec![0.0_f64; self.civs.len()];
        let mut dry = vec![0.0_f64; self.civs.len()];
        let mut total = vec![0.0_f64; self.civs.len()];
        for region in 1..self.owner.len() {
            let owner = self.owner[region] as usize;
            if owner == 0 {
                continue;
            }
            people[owner] += self.people[region];
            room[owner] += self.capacity(region as u16);
            total[owner] += 1.0;
            dry[owner] += f64::from(u8::from(self.drought[region] > 0));
        }
        let year = self.year;
        for &id in realms {
            let slot = id as usize;
            let inner = self
                .politics
                .inner
                .entry(id)
                .or_insert_with(|| Inner::new(year));
            inner.fullness = people[slot] / room[slot].max(1.0);
            inner.dry = dry[slot] / total[slot].max(1.0);
        }
    }

    /// Keeps the government in line with the rank of the realm.
    fn fit_government(&mut self, id: u16) {
        let year = self.year;
        self.politics
            .inner
            .entry(id)
            .or_insert_with(|| Inner::new(year));
        let civ = self.civ(id);
        let fitted = match (civ.stage, civ.government) {
            (stage::TRIBE | stage::CHIEFDOM, _) => gov::CHIEFDOM,
            (_, gov::CHIEFDOM) => {
                if civ.stage == stage::EMPIRE {
                    gov::EMPIRE
                } else {
                    gov::MONARCHY
                }
            }
            (stage::EMPIRE, gov::MONARCHY) => gov::EMPIRE,
            (stage::KINGDOM, gov::EMPIRE) => gov::MONARCHY,
            (_, other) => other,
        };
        if fitted != civ.government {
            self.civ_mut(id).government = fitted;
            if let Some(inner) = self.politics.inner.get_mut(&id) {
                inner.since = year;
            }
        }
    }

    /// The slow rise and fall of hunger, nobles, inequality and trust.
    fn move_pressures(&mut self, id: u16) {
        let (pace, wealth, stability, weariness, golden, government, stage, since) = {
            let civ = self.civ(id);
            (
                pace(civ.age),
                civ.wealth.clamp(0.0, 3.0),
                civ.stability,
                civ.weariness,
                civ.golden_until > self.year,
                civ.government,
                civ.stage,
                self.politics.inner.get(&id).map_or(self.year, |i| i.since),
            )
        };
        let regime_age = f64::from(self.year - since);
        let Some(inner) = self.politics.inner.get_mut(&id) else {
            return;
        };

        let crowd = ((inner.fullness - 0.65) / 0.5).clamp(0.0, 1.0);
        let want = (crowd + 0.5 * inner.dry).clamp(0.0, 1.0);
        inner.hunger += 0.03 * pace * (want - inner.hunger);

        // Peace and wealth breed nobles; strife kills them off.
        let grow = if stability >= 0.45 {
            0.005 * (0.4 + wealth / 5.0) * (1.0 - inner.elites / 1.5)
        } else {
            -0.012
        };
        inner.elites = (inner.elites + pace * grow - pace * 0.0004).clamp(0.0, 1.5);

        let rule = match government {
            gov::DEMOCRACY => -0.15,
            gov::REPUBLIC => -0.06,
            gov::DICTATORSHIP => 0.1,
            _ => 0.0,
        };
        let gap =
            0.15 + 0.08 * f64::from(stage) + 0.04 * wealth + 0.22 * inner.elites.min(1.2) + rule;
        inner.inequality += 0.012 * pace * (gap.clamp(0.0, 1.0) - inner.inequality);

        // Rulers who last without answering to anyone wear out their welcome.
        let worn = match government {
            gov::DICTATORSHIP => (regime_age / 70.0).min(0.45),
            gov::MONARCHY | gov::EMPIRE => (regime_age / 500.0).min(0.2),
            _ => 0.0,
        };
        let trust = 0.92 - 0.5 * inner.hunger - 0.3 * (1.0 - stability) - 0.2 * weariness - worn
            + if golden { 0.1 } else { 0.0 }
            + match government {
                gov::DEMOCRACY => 0.06,
                gov::THEOCRACY => 0.04,
                _ => 0.0,
            }
            - (if inner.police { 0.05 } else { 0.0 });
        inner.legitimacy += 0.03 * pace * (trust.clamp(0.0, 1.0) - inner.legitimacy);
        inner.turmoil *= if inner.police { 0.7 } else { 0.85 };
    }

    /// A late, authoritarian realm may build a secret police that quiets dissent at a
    /// cost in trust, and now and then acts in the open.
    fn keep_secret_police(&mut self, id: u16) {
        let civ = self.civ(id);
        let (age, government, name, capital) = (
            civ.age,
            civ.government,
            civ.name.clone(),
            self.settlements[civ.capital as usize].region,
        );
        let allowed = age >= age::INDUSTRIAL
            && matches!(
                government,
                gov::DICTATORSHIP | gov::EMPIRE | gov::MONARCHY | gov::THEOCRACY
            );
        let active = self
            .politics
            .inner
            .get(&id)
            .is_some_and(|inner| inner.police);
        if active {
            if !allowed {
                if let Some(inner) = self.politics.inner.get_mut(&id) {
                    inner.police = false;
                }
                let text = format!("*{name}* dissolved its secret police.");
                self.log(event::POLITICS, &[id], capital, false, text);
                self.set_last_why(0, "the new government had no use for it");
            } else if self.dice.politics.chance(0.005) {
                let text = match self.dice.politics.below(3) {
                    0 => format!("The secret police of *{name}* arrested a circle of plotters."),
                    1 => format!(
                        "The secret police of *{name}* silenced a newspaper and jailed its editor."
                    ),
                    _ => format!(
                        "The secret police of *{name}* broke up a strike before it could spread."
                    ),
                };
                self.log(event::POLITICS, &[id], capital, false, text);
                self.set_last_why(0, "a ruler who feared plots");
            }
            return;
        }
        if !allowed {
            return;
        }
        if self.dice.politics.chance(0.015) {
            if let Some(inner) = self.politics.inner.get_mut(&id) {
                inner.police = true;
            }
            let text = format!("*{name}* founded a secret police to watch its people.");
            self.log(event::POLITICS, &[id], capital, false, text);
            self.set_last_why(0, "a ruler who feared the people");
        }
    }

    /// Past a threshold of pressure, each year risks a reform or a revolution.
    fn reach_crisis(&mut self, id: u16) {
        let Some(inner) = self.politics.inner.get(&id) else {
            return;
        };
        let civ = self.civ(id);
        let (age, stage) = (civ.age, civ.stage);
        if self.year - inner.last_change < COOLDOWN {
            return;
        }
        let strain = inner.pressure(civ.government) - 1.2;
        let trusted = inner.legitimacy > 0.3;
        if strain <= 0.0 {
            return;
        }
        let odds = (0.016 * strain * (1.0 + 0.5 * pace(age))).min(0.1);
        if !self.dice.politics.chance(odds) {
            return;
        }
        let late = age >= age::INDUSTRIAL;
        let wise = stage >= stage::KINGDOM && trusted;
        if wise && self.dice.politics.chance(if late { 0.45 } else { 0.25 }) {
            self.reform(id);
        } else {
            self.revolt(id, None);
        }
    }

    /// Changes of government that nobody has to die for.
    fn drift_government(&mut self, id: u16) {
        let Some(inner) = self.politics.inner.get(&id) else {
            return;
        };
        let civ = self.civ(id);
        if self.year - inner.last_change < COOLDOWN || civ.stage < stage::KINGDOM {
            return;
        }
        let (age, government, faith) = (civ.age, civ.government, civ.faith != 0);
        let (stable, empire) = (civ.stability > 0.4, civ.stage == stage::EMPIRE);
        let rich = self.trading_towns(id) >= 3;
        let roll = self.dice.politics.fraction();
        let next = if age >= age::INDUSTRIAL
            && stable
            && matches!(government, gov::MONARCHY | gov::EMPIRE | gov::REPUBLIC)
            && roll < 0.02 * pace(age)
        {
            Some(gov::DEMOCRACY)
        } else if (age::ANCIENT..age::INDUSTRIAL).contains(&age)
            && rich
            && matches!(government, gov::MONARCHY | gov::EMPIRE)
            && roll < 0.0015
        {
            Some(gov::REPUBLIC)
        } else if faith
            && (age::ANCIENT..age::SAIL).contains(&age)
            && government == gov::MONARCHY
            && roll < 0.0003
        {
            Some(gov::THEOCRACY)
        } else if government == gov::REPUBLIC && empire && age < age::INDUSTRIAL && roll < 0.002 {
            Some(gov::EMPIRE)
        } else {
            None
        };
        if let Some(next) = next {
            self.change_government(id, next);
        }
    }

    /// How many towns of any size above a village the realm has.
    fn trading_towns(&self, id: u16) -> usize {
        self.settlements_of(id)
            .into_iter()
            .filter(|&town| self.settlements[town as usize].size >= size::TOWN)
            .count()
    }

    /// Neighbors of a realm that has a revolution may catch it a few years later.
    fn catch_revolutions(&mut self) {
        let year = self.year;
        let (due, later): (Vec<_>, Vec<_>) = std::mem::take(&mut self.politics.catching)
            .into_iter()
            .partition(|&(_, when, _)| when <= year);
        self.politics.catching = later;
        for (id, _, from) in due {
            let ready = self.is_alive(id)
                && self.politics.inner.get(&id).is_some_and(|inner| {
                    year - inner.last_change >= COOLDOWN
                        && inner.pressure(self.civ(id).government) > 0.95
                });
            if ready {
                self.revolt(id, Some(from));
            }
        }
    }

    fn cause_of(&mut self, id: u16) -> Cause {
        let civ = self.civ(id);
        let inner = &self.politics.inner[&id];
        let hunger = inner.hunger;
        let nobles = (inner.elites - 0.4).max(0.0);
        let people = inner.inequality * 0.6 + (1.0 - inner.legitimacy) * 0.6;
        let top = hunger.max(nobles).max(people);
        let soldiers = matches!(civ.government, gov::EMPIRE | gov::DICTATORSHIP)
            || civ.temper > 0.8
            || civ.weariness > 0.5;
        if top == nobles {
            if soldiers && self.dice.politics.chance(0.5) {
                Cause::Army
            } else {
                Cause::Nobles
            }
        } else if top == hunger {
            Cause::Hunger
        } else {
            Cause::People
        }
    }

    /// The ruler falls. The government may change, the banner changes, the land burns for a while.
    fn revolt(&mut self, id: u16, catching: Option<u16>) {
        let cause = self.cause_of(id);
        let before = self.civ(id).government;
        let next = self.after_revolution(id, cause);
        let year = self.year;
        let (flag, seed) = (self.civ(id).flag, self.dice.politics.below(5) as u8);
        let civ = self.civ_mut(id);
        civ.flag = (flag + 1 + seed) % 6;
        civ.government = next;
        if let Some(inner) = self.politics.inner.get_mut(&id) {
            inner.elites = 0.3;
            inner.hunger *= 0.6;
            inner.inequality *= 0.7;
            inner.legitimacy = 0.65;
            inner.turmoil = 1.0;
            inner.last_change = year;
            if next != before {
                inner.since = year;
            }
        }
        self.start_revolt_in_streets(id);
        let text = self.revolution_text(id, cause, before, next, catching);
        let civs: Vec<u16> = catching.into_iter().chain([id]).collect();
        let major = self.civ(id).stage >= stage::KINGDOM;
        let capital = self.settlements[self.civ(id).capital as usize].region;
        let (cause, why) = self.revolt_cause(id, cause, catching);
        let event = self.log_why(event::POLITICS, &civs, capital, major, text, cause, &why);
        self.trace_set(trace::UPHEAVAL, u32::from(id), event);
        self.note_firsts(id, event, before, next);
        // A wave only travels one step, or the whole world would never rest.
        if self.civ(id).age >= age::INFORMATION && catching.is_none() {
            self.schedule_spread(id);
        }
    }

    /// The earlier event behind a revolt, and a few words on why.
    fn revolt_cause(&self, id: u16, cause: Cause, catching: Option<u16>) -> (u32, String) {
        let id32 = u32::from(id);
        if let Some(from) = catching {
            let earlier = self.trace_of(trace::UPHEAVAL, u32::from(from), 5);
            return (
                earlier,
                crate::war::fit("the revolution in ", &self.civ(from).name),
            );
        }
        let hunger = self.trace_of(trace::HUNGER, id32, 15);
        let defeat = self.trace_of(trace::DEFEAT, id32, 15);
        let lost = self.trace_of(trace::LOST_CAPITAL, id32, 25);
        let (event, why) = match cause {
            Cause::Hunger => (hunger, "hunger in the cities"),
            Cause::Army if lost != 0 => (lost, "an army shamed by a lost capital"),
            Cause::Army if defeat != 0 => (defeat, "an army shamed by a lost war"),
            Cause::Army => (0, "an army the court could not control"),
            Cause::Nobles => (0, "nobles who wanted a bigger share"),
            Cause::People if hunger != 0 => (hunger, "a people tired of hunger and its rulers"),
            Cause::People => (0, "a people tired of its rulers"),
        };
        (event, why.to_owned())
    }

    /// Marks a few regions as in revolt for a handful of years.
    fn start_revolt_in_streets(&mut self, id: u16) {
        let mut lands = self.regions_of(id);
        let capital = self.settlements[self.civ(id).capital as usize].region;
        let count = (lands.len() / 8).clamp(1, 8);
        let mut chosen = vec![capital];
        lands.retain(|&region| region != capital);
        while chosen.len() < count && !lands.is_empty() {
            let pick = self.dice.politics.below(lands.len() as u32) as usize;
            chosen.push(lands.remove(pick));
        }
        for region in chosen {
            let until = self.year + 3 + self.dice.politics.below(5) as i32;
            self.set_state(region, land_state::REVOLT, true);
            self.politics.revolts.push(Revolt { region, until });
        }
    }

    /// In the information age a revolution travels fast.
    fn schedule_spread(&mut self, id: u16) {
        let mut next_door = BTreeSet::new();
        for region in self.regions_of(id) {
            for &n in &self.world.regions[region as usize].neighbors {
                let other = self.owner[n as usize];
                if other != 0 && other != id && self.civ(other).age >= age::MODERN {
                    next_door.insert(other);
                }
            }
        }
        for other in next_door {
            if self.dice.politics.chance(0.4) {
                let when = self.year + 1 + self.dice.politics.below(4) as i32;
                self.politics.catching.push((other, when, id));
            }
        }
    }

    /// Weighted pick of what takes over after a revolution.
    fn after_revolution(&mut self, id: u16, cause: Cause) -> u8 {
        let civ = self.civ(id);
        let (age, now, faith, stage) = (civ.age, civ.government, civ.faith != 0, civ.stage);
        if stage < stage::KINGDOM {
            return gov::CHIEFDOM;
        }
        let deep = self.politics.inner[&id].legitimacy < 0.3;
        let crown = if stage == stage::EMPIRE {
            gov::EMPIRE
        } else {
            gov::MONARCHY
        };
        let rich = self.trading_towns(id) >= 3;
        let modern = age >= age::MODERN;
        let free = age >= age::INDUSTRIAL;
        let people = cause == Cause::People || cause == Cause::Hunger;
        let mut options: Vec<(u8, u32)> = Vec::new();
        match now {
            gov::DEMOCRACY => {
                options.push((gov::DEMOCRACY, 4));
                options.push((gov::DICTATORSHIP, if modern && deep { 8 } else { 1 }));
            }
            gov::DICTATORSHIP => {
                options.push((gov::DICTATORSHIP, 3));
                options.push((if free { gov::DEMOCRACY } else { crown }, 5));
                options.push((gov::REPUBLIC, 2));
            }
            gov::REPUBLIC => {
                options.push((gov::REPUBLIC, 3));
                options.push((crown, if cause == Cause::Army { 6 } else { 2 }));
                if free {
                    options.push((gov::DEMOCRACY, 5));
                }
                if modern && deep {
                    options.push((gov::DICTATORSHIP, 3));
                }
            }
            gov::THEOCRACY => {
                options.push((gov::THEOCRACY, 2));
                options.push((crown, 4));
                options.push((gov::REPUBLIC, if rich { 2 } else { 0 }));
            }
            _ => {
                options.push((now, 5));
                if age >= age::ANCIENT && rich && !free {
                    options.push((gov::REPUBLIC, if people { 4 } else { 1 }));
                }
                if free {
                    options.push((gov::DEMOCRACY, if people { 6 } else { 3 }));
                    options.push((gov::REPUBLIC, 1));
                }
                if modern && deep {
                    options.push((gov::DICTATORSHIP, 6));
                }
                if faith && age < age::SAIL {
                    options.push((gov::THEOCRACY, 1));
                }
            }
        }
        let total: u32 = options.iter().map(|&(_, weight)| weight).sum();
        let mut roll = self.dice.politics.below(total.max(1));
        for (government, weight) in options {
            if roll < weight {
                return government;
            }
            roll -= weight;
        }
        now
    }

    fn revolution_text(
        &mut self,
        id: u16,
        cause: Cause,
        before: u8,
        next: u8,
        catching: Option<u16>,
    ) -> String {
        let c = self.civ(id).name.clone();
        let late = self.civ(id).age >= age::SAIL;
        let which = self.dice.politics.below(3);
        let base = if let Some(from) = catching {
            let f = self.civ(from).name.clone();
            match which {
                0 => format!("The news from *{f}* set *{c}* alight, and its rulers fell."),
                1 => format!("*{c}* followed *{f}* into revolution within weeks."),
                _ => format!("Crowds in *{c}* copied those of *{f}* and took the streets."),
            }
        } else {
            match (cause, late) {
                (Cause::Hunger, false) => match which {
                    0 => format!("Bread riots in *{c}* brought down the ruler."),
                    1 => format!("Empty granaries and angry crowds ended the old court of *{c}*."),
                    _ => format!("Hunger drove the poor of *{c}* to storm the palace."),
                },
                (Cause::Hunger, true) => match which {
                    0 => format!("Food riots swept *{c}* and the government fell."),
                    1 => format!("Hungry crowds in the cities of *{c}* forced the rulers out."),
                    _ => format!("Bread queues in *{c}* turned into barricades."),
                },
                (Cause::Nobles, false) => match which {
                    0 => format!("A palace coup in *{c}* put a rival noble on top."),
                    1 => format!("Rival nobles of *{c}* murdered the ruler and split the spoils."),
                    _ => format!(
                        "Too many nobles chased too few posts, and *{c}* tore itself apart."
                    ),
                },
                (Cause::Nobles, true) => match which {
                    0 => format!("A clique of officers seized power in *{c}* in one night."),
                    1 => format!("A coup in *{c}* swept out the old ruling circle."),
                    _ => format!("Rival cliques split the government of *{c}*, and one won."),
                },
                (Cause::Army, _) => match which {
                    0 => format!("A general marched on the capital of *{c}* and took power."),
                    1 => format!("The army of *{c}* turned on its masters."),
                    _ => format!("A victorious general led his men home and seized *{c}*."),
                },
                (Cause::People, _) => match which {
                    0 => format!("A people's assembly in *{c}* stripped the ruler of power."),
                    1 => format!(
                        "The citizens of *{c}* met in the square and dismissed their rulers."
                    ),
                    _ => format!("Mass protests in *{c}* ended the old order."),
                },
            }
        };
        if next == before {
            return base;
        }
        let name = government_name(next);
        let article = if name.starts_with('e') { "an" } else { "a" };
        let tail = format!(" It became {article} {name}.");
        if base.chars().count() + tail.chars().count() <= 120 {
            base + &tail
        } else {
            base
        }
    }

    /// A realm that turns itself around on its own.
    fn reform(&mut self, id: u16) {
        let civ = self.civ(id);
        let (age, now) = (civ.age, civ.government);
        let free = age >= age::INDUSTRIAL;
        let c = civ.name.clone();
        let year = self.year;
        let next = if free && now != gov::DEMOCRACY && now != gov::DICTATORSHIP {
            gov::DEMOCRACY
        } else {
            now
        };
        if let Some(inner) = self.politics.inner.get_mut(&id) {
            inner.elites *= 0.6;
            inner.hunger *= 0.6;
            inner.inequality *= 0.6;
            inner.legitimacy = (inner.legitimacy + 0.25).min(0.9);
            inner.last_change = year;
            if next != now {
                inner.since = year;
            }
        }
        self.civ_mut(id).government = next;
        let which = self.dice.politics.below(3);
        let text = if next != now {
            match which {
                0 => format!("*{c}* gave votes to all adults and became a democracy."),
                1 => format!(
                    "After years of petitions, *{c}* opened its vote to all and became a democracy."
                ),
                _ => format!("*{c}* wrote a constitution and held its first free vote."),
            }
        } else if age >= age::SAIL {
            match which {
                0 => format!("*{c}* passed a charter of rights and the unrest died down."),
                1 => format!("The rulers of *{c}* gave way on taxes and laws, and kept the peace."),
                _ => format!("*{c}* shared land and power more widely and calmed its people."),
            }
        } else {
            match which {
                0 => format!("*{c}* shared out land to the poor and eased the strain."),
                1 => format!("The nobles of *{c}* signed a charter of rights and kept the peace."),
                _ => format!(
                    "The ruler of *{c}* cut taxes and fed the hungry, and the realm calmed."
                ),
            }
        };
        let major = self.civ(id).stage >= stage::KINGDOM && next != now;
        let capital = self.settlements[self.civ(id).capital as usize].region;
        let (cause, why) = match self.trace_of(trace::UPHEAVAL, u32::from(id), 12) {
            0 => (0, "pressure from a restless people"),
            revolt => (revolt, "a revolt that rulers had to answer"),
        };
        let event = self.log_why(event::POLITICS, &[id], capital, major, text, cause, why);
        self.note_firsts(id, event, now, next);
    }

    /// A change of government that is not a revolt.
    fn change_government(&mut self, id: u16, next: u8) {
        let (c, before) = {
            let civ = self.civ(id);
            (civ.name.clone(), civ.government)
        };
        let year = self.year;
        self.civ_mut(id).government = next;
        if let Some(inner) = self.politics.inner.get_mut(&id) {
            inner.last_change = year;
            inner.since = year;
            inner.legitimacy = (inner.legitimacy + 0.1).min(0.95);
        }
        let which = self.dice.politics.below(3);
        let text = match (next, which) {
            (gov::DEMOCRACY, 0) => format!("*{c}* gave every adult a vote and became a democracy."),
            (gov::DEMOCRACY, 1) => {
                format!("*{c}* wrote a constitution and held its first free vote.")
            }
            (gov::DEMOCRACY, _) => {
                format!("Parliament took over the rule of *{c}*, and the crown became a symbol.")
            }
            (gov::REPUBLIC, 0) => format!("*{c}* abolished the crown and became a republic."),
            (gov::REPUBLIC, 1) => format!("The council of *{c}* took the power from its king."),
            (gov::REPUBLIC, _) => {
                format!("The great houses of *{c}* chose consuls in place of a king.")
            }
            (gov::THEOCRACY, 0) => {
                format!("The priests of *{c}* took the throne and ruled in the god's name.")
            }
            (gov::THEOCRACY, 1) => {
                format!("*{c}* was made a holy realm, ruled by its high priest.")
            }
            (gov::THEOCRACY, _) => format!("The temple of *{c}* rose above the crown."),
            (_, 0) => format!("The republic of *{c}* fell to a single ruler and became an empire."),
            (_, 1) => format!("An emperor took the place of the consuls of *{c}*."),
            (_, _) => format!("*{c}* ended its republic and crowned an emperor."),
        };
        let major = matches!(next, gov::DEMOCRACY | gov::REPUBLIC | gov::THEOCRACY);
        let capital = self.settlements[self.civ(id).capital as usize].region;
        let why = match next {
            gov::DEMOCRACY => "a people who wanted a vote",
            gov::REPUBLIC => "great houses who tired of kings",
            gov::THEOCRACY => "a priesthood grown strong",
            _ => "a ruler who outgrew the old laws",
        };
        let event = self.log_why(event::POLITICS, &[id], capital, major, text, 0, why);
        self.note_firsts(id, event, before, next);
    }

    /// The world's first republic and first democracy are turning points.
    fn note_firsts(&mut self, id: u16, event: u32, before: u8, next: u8) {
        if next == before {
            return;
        }
        let first = match next {
            gov::REPUBLIC if !self.politics.first_republic => {
                self.politics.first_republic = true;
                true
            }
            gov::DEMOCRACY if !self.politics.first_democracy => {
                self.politics.first_democracy = true;
                true
            }
            _ => false,
        };
        if first {
            self.mark_epoch(event);
            self.mark_key(id, event);
        }
    }

    pub fn politics_effect(&self, civ: u16) -> Effect {
        let Some(inner) = self.politics.inner.get(&civ) else {
            return Effect::NONE;
        };
        let civ = self.civ(civ);
        let pressure = inner.pressure(civ.government);
        let mut effect = Effect::NONE;
        effect.stability =
            (0.05 - 0.16 * (pressure - 0.7).max(0.0) - 0.22 * inner.turmoil).clamp(-0.25, 0.08);
        let regime = f64::from(self.year - inner.since);
        match civ.government {
            gov::CHIEFDOM => effect.governs = 0.95,
            gov::MONARCHY => effect.stability += 0.02,
            gov::EMPIRE => {
                effect.governs = 1.25;
                effect.arms = 1.1;
                effect.learning = 0.97;
            }
            gov::REPUBLIC => {
                effect.learning = 1.1;
                effect.wealth = 1.12;
                effect.arms = 0.95;
                effect.governs = 0.9;
            }
            gov::DEMOCRACY => {
                effect.learning = 1.15;
                effect.wealth = 1.2;
                effect.arms = 0.93;
                effect.temper = -0.1;
            }
            gov::DICTATORSHIP => {
                // Firm at first, brittle after a few decades.
                effect.arms = 1.2;
                effect.learning = 0.85;
                effect.temper = 0.15;
                effect.stability += 0.1 - (regime / 400.0).min(0.2);
            }
            _ => {
                effect.learning = 0.9;
                effect.wealth = 0.95;
                effect.temper = 0.05;
                effect.stability += 0.04;
            }
        }
        effect
    }

    /// How close a realm is to breaking, about 0.5 to 2.5, or 0 when it has no inner state.
    /// Read by the story layer only.
    pub fn pressure_of(&self, civ: u16) -> f64 {
        self.politics
            .inner
            .get(&civ)
            .map_or(0.0, |inner| inner.pressure(self.civ(civ).government))
    }

    /// What this realm struggles with, in a few words each, worst first.
    pub fn troubles_of(&self, civ: u16) -> Vec<String> {
        let Some(inner) = self.politics.inner.get(&civ) else {
            return Vec::new();
        };
        if !self.is_alive(civ) {
            return Vec::new();
        }
        let trust = match self.civ(civ).government {
            gov::EMPIRE | gov::MONARCHY => "The people have lost faith in the crown",
            gov::REPUBLIC => "The people have lost faith in the council",
            gov::DEMOCRACY => "The people have lost faith in the government",
            gov::DICTATORSHIP => "The people have stopped fearing the strongman",
            _ => "The people have lost faith in their rulers",
        };
        let mut found: Vec<(f64, &str)> = Vec::new();
        let mut add = |level: f64, line: &'static str| {
            if level > 0.0 {
                found.push((level, line));
            }
        };
        add((inner.elites - 0.9) / 0.6, "Too many nobles, too few posts");
        add((inner.hunger - 0.5) / 0.5, "Grain is short");
        add(
            (inner.inequality - 0.6) / 0.4,
            "The rich grow richer and the poor angrier",
        );
        add((0.4 - inner.legitimacy) / 0.4, trust);
        add((inner.turmoil - 0.3) / 0.7, "Order has not yet returned");
        found.sort_by(|a, b| b.0.total_cmp(&a.0));
        found
            .into_iter()
            .take(3)
            .map(|(_, line)| line.to_owned())
            .collect()
    }
}
