//! Volcanoes, earthquakes, tsunamis and plagues that travel from region to region.

use std::collections::BTreeMap;

use crate::{
    contract::{age, biome, event, land_state, site_kind, size, stage, status},
    economy::Good,
    effects::Effect,
    hash::StateHasher,
    history::{History, trace},
};

const SMALL: u8 = 0;
const GREAT: u8 = 1;
const MODERN: u8 = 2;
/// Knowledge at which a people has vaccines.
const VACCINES: f64 = 4.5;

const VOLCANO_STARTS: [&str; 12] = [
    "Kar", "Vul", "Thar", "Mor", "Zan", "Orr", "Hes", "Bel", "Ten", "Ash", "Gor", "Ura",
];
const VOLCANO_ENDS: [&str; 8] = ["un", "ak", "ora", "mun", "adh", "ello", "ith", "oru"];

const OLD_ADJECTIVES: [&str; 9] = [
    "Grey", "Red", "Pale", "Weeping", "Burning", "Black", "Creeping", "Yellow", "Hollow",
];
const OLD_NOUNS: [&str; 7] = [
    "Fever", "Cough", "Wasting", "Rash", "Chill", "Flux", "Blight",
];
const MEDIEVAL_ADJECTIVES: [&str; 8] = [
    "Sweating", "Weeping", "Black", "Dancing", "Rotting", "Shaking", "Blue", "Swelling",
];
const MEDIEVAL_NOUNS: [&str; 6] = [
    "Death",
    "Sickness",
    "Plague",
    "Pestilence",
    "Murrain",
    "Fever",
];
const LATE_ADJECTIVES: [&str; 8] = [
    "Factory", "Coal", "Winter", "Great", "Crowded", "Grey", "Harbor", "Slum",
];
const LATE_NOUNS: [&str; 6] = ["Lung", "Pox", "Flu", "Cough", "Fever", "Cholera"];
const PANDEMIC_ADJECTIVES: [&str; 6] = ["Swift", "Crown", "Winter", "Border", "Airborne", "Silent"];
const PANDEMIC_NOUNS: [&str; 4] = ["Flu", "Fever", "Cough", "Syndrome"];

/// A disease that is spreading now.
struct Plague {
    serial: u16,
    name: String,
    kind: u8,
    start: i32,
    origin: u16,
    /// Chance per link and year, before density.
    beta: f64,
    /// Share of a region's people lost over its whole sickness, lowest and highest.
    loss: (f64, f64),
    longest: u8,
    /// It stops spreading once this many have died.
    target: f64,
    dead: f64,
    year_dead: f64,
    peak: f64,
    worst_told: bool,
    stopped: bool,
    sick: u32,
    regions: u32,
    civs: BTreeMap<u16, f64>,
}

#[derive(Default)]
pub struct DisasterState {
    /// 0774: plague dead since the last decade's statistics. Reporting only, like the stats it
    /// feeds, so it is not hashed.
    pub decade_dead: f64,
    volcanoes: Vec<(u16, u16)>,
    next_wake: i32,
    /// Year and ash radius of the great eruptions still to come.
    great: Vec<(i32, f64)>,
    greatest: f64,
    great_plagues: Vec<i32>,
    pandemics: Vec<i32>,
    faults: Vec<u16>,
    coasts: Vec<u16>,
    plagues: Vec<Plague>,
    serial: u16,
    // Per region.
    sick_left: Vec<u8>,
    sick_by: Vec<u16>,
    rate: Vec<f64>,
    immune_until: Vec<i32>,
    ash_left: Vec<u8>,
    ash_food: Vec<f64>,
    /// Years of locusts left, and what they leave of the harvest.
    pest_left: Vec<u8>,
    pest_food: Vec<f64>,
    /// Years of cattle plague left, and what they leave of the herds.
    cattle_left: Vec<u8>,
    cattle_food: Vec<f64>,
    // Per civ.
    unrest: Vec<f64>,
    /// Year until which, and by how much, survivors of a great plague earn more.
    boom: BTreeMap<u16, (i32, f64)>,
    /// Year until which, and by how much, a quake or wave cut wealth.
    hurt: BTreeMap<u16, (i32, f64)>,
    /// 0249: year each settlement last burned, so one city is not burned twice in a lifetime.
    burned: BTreeMap<u16, i32>,
}

impl DisasterState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for &(site, region) in &self.volcanoes {
            hasher.u16(site);
            hasher.u16(region);
        }
        hasher.i32(self.next_wake);
        for &(year, radius) in &self.great {
            hasher.i32(year);
            hasher.f64(radius);
        }
        for &year in self.great_plagues.iter().chain(&self.pandemics) {
            hasher.i32(year);
        }
        hasher.u16(self.serial);
        for p in &self.plagues {
            hasher.u16(p.serial);
            hasher.str(&p.name);
            hasher.bytes(&[p.kind, u8::from(p.worst_told), u8::from(p.stopped)]);
            hasher.i32(p.start);
            hasher.u16(p.origin);
            for value in [p.beta, p.target, p.dead, p.year_dead, p.peak] {
                hasher.f64(value);
            }
            hasher.u32(p.sick);
            hasher.u32(p.regions);
            for (&civ, &dead) in &p.civs {
                hasher.u16(civ);
                hasher.f64(dead);
            }
        }
        for region in 0..self.sick_left.len() {
            hasher.bytes(&[
                self.sick_left[region],
                self.ash_left[region],
                self.pest_left[region],
                self.cattle_left[region],
            ]);
            hasher.u16(self.sick_by[region]);
            hasher.f64(self.rate[region]);
            hasher.i32(self.immune_until[region]);
            hasher.f64(self.ash_food[region]);
            hasher.f64(self.pest_food[region]);
            hasher.f64(self.cattle_food[region]);
        }
        for &value in &self.unrest {
            hasher.f64(value);
        }
        for map in [&self.boom, &self.hurt] {
            for (&civ, &(until, by)) in map {
                hasher.u16(civ);
                hasher.i32(until);
                hasher.f64(by);
            }
        }
        for (&town, &year) in &self.burned {
            hasher.u16(town);
            hasher.i32(year);
        }
    }
}

/// "about 40 thousand" or "about 1.2 million".
fn count(people: f64) -> String {
    if people >= 1_000_000.0 {
        format!("about {:.1} million", people / 1_000_000.0)
    } else if people >= 10_000.0 {
        format!("about {} thousand", (people / 1_000.0).round())
    } else {
        format!("about {}", ((people / 100.0).round() * 100.0).max(100.0))
    }
}

fn capital(text: &str) -> String {
    let mut chars = text.chars();
    chars
        .next()
        .map(|first| first.to_uppercase().chain(chars).collect())
        .unwrap_or_default()
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_disasters(&mut self) {
        let slots = self.owner.len();
        let state = &mut self.disasters;
        state.sick_left = vec![0; slots];
        state.sick_by = vec![0; slots];
        state.rate = vec![0.0; slots];
        state.immune_until = vec![i32::MIN; slots];
        state.ash_left = vec![0; slots];
        state.ash_food = vec![1.0; slots];
        state.pest_left = vec![0; slots];
        state.pest_food = vec![1.0; slots];
        state.cattle_left = vec![0; slots];
        state.cattle_food = vec![1.0; slots];
        // The ground shakes along the borders of the plates, and at times in old mountains.
        state.faults = (1..slots as u16)
            .filter(|&r| {
                let land = &self.world.regions[r as usize];
                land.strain > 0.3 || (land.biome == biome::MOUNTAIN && r % 4 == 0)
            })
            .collect();
        state.coasts = (1..slots as u16)
            .filter(|&r| self.world.regions[r as usize].coast)
            .collect();
        self.place_volcanoes();
        let dice = &mut self.dice.disasters;
        self.disasters.next_wake = self.year + dice.between(150, 500);
        let eruptions = dice.between(1, 3);
        let width = 4_300 / eruptions;
        for slot in 0..eruptions {
            let year = -2_300 + slot * width + dice.below(width as u32) as i32;
            self.disasters.great.push((year, dice.range(40.0, 90.0)));
        }
        self.disasters.greatest = self
            .disasters
            .great
            .iter()
            .fold(0.0, |m, g| f64::max(m, g.1));
        let plagues = dice.between(3, 7);
        let width = 4_000 / plagues;
        for slot in 0..plagues {
            let year = -2_300 + slot * width + dice.below(width as u32) as i32;
            self.disasters.great_plagues.push(year);
        }
        for _ in 0..dice.between(1, 2) {
            self.disasters
                .pandemics
                .push(1_950 + dice.below(450) as i32);
        }
        self.disasters.pandemics.sort_unstable();
    }

    /// Where one plate dives under another, where land tears open and over hot spots,
    /// well apart. They stand forever.
    fn place_volcanoes(&mut self) {
        let slots = self.owner.len() as u16;
        let mut on_land: BTreeMap<u16, u32> = BTreeMap::new();
        for region in 1..slots {
            *on_land
                .entry(self.world.regions[region as usize].landmass)
                .or_default() += 1;
        }
        let fitting: Vec<u16> = (1..slots)
            .filter(|&r| {
                let land = &self.world.regions[r as usize];
                land.biome == biome::MOUNTAIN || on_land[&land.landmass] <= 5
            })
            .collect();
        let wanted = self.dice.disasters.between(5, 9) as usize;
        let mut chosen: Vec<u16> = Vec::new();
        let fiery: Vec<u16> = (1..slots)
            .filter(|&r| self.world.regions[r as usize].fire > 0.35)
            .collect();
        for (pool, gap) in [(fiery, 45.0), (fitting, 45.0), ((1..slots).collect(), 20.0)] {
            for _ in 0..800 {
                if chosen.len() >= wanted || pool.is_empty() {
                    break;
                }
                let region = *self.dice.disasters.pick(&pool);
                if chosen.iter().all(|&c| self.distance(c, region) > gap) {
                    chosen.push(region);
                }
            }
        }
        for region in chosen {
            let name = self.namer.special(|rng| {
                format!(
                    "Mount {}{}",
                    rng.pick(&VOLCANO_STARTS),
                    rng.pick(&VOLCANO_ENDS)
                )
            });
            let site = self.add_site(site_kind::VOLCANO, 0, region, name);
            self.disasters.volcanoes.push((site, region));
        }
    }

    /// Runs every year.
    pub fn strike(&mut self) {
        self.fade_ash();
        self.fade_pests();
        self.fade_cattle();
        self.wake_volcanoes();
        let often = self.tuning.disasters;
        let (quake, wave) = (
            self.dice.disasters.chance(0.012 * often),
            self.dice.disasters.chance(0.008 * often),
        );
        if quake {
            self.shake(true);
        }
        if wave {
            self.shake(false);
        }
        self.start_plagues();
        self.run_plagues();
        self.measure_unrest();
        if self.dice.disasters.chance(0.012 * often) {
            self.swarm();
        }
        if self.dice.disasters.chance(0.01 * often) {
            self.cattle_plague();
        }
        self.burn_cities();
    }

    /// 0249: a great fire in a crowded city of timber houses. Brick, water mains and fire brigades
    /// end them in the industrial age; a city that burned is spared for 150 years.
    fn burn_cities(&mut self) {
        if !self.dice.fires.chance(0.025 * self.tuning.disasters) {
            return;
        }
        let year = self.year;
        let towns: Vec<u16> = (0..self.settlements.len())
            .filter(|&i| {
                let s = &self.settlements[i];
                s.ended.is_none()
                    && s.size >= size::WALLED_TOWN
                    && s.civ != 0
                    && self.is_alive(s.civ)
                    && (age::ANCIENT..=age::SAIL).contains(&self.civ(s.civ).age)
                    && self.people[s.region as usize] >= 15_000.0
                    && self
                        .disasters
                        .burned
                        .get(&(i as u16))
                        .is_none_or(|&last| year - last >= 150)
            })
            .map(|i| i as u16)
            .collect();
        if towns.is_empty() {
            return;
        }
        let town = *self.dice.fires.pick(&towns);
        let (name, civ, region) = {
            let s = &self.settlements[town as usize];
            (s.name.clone(), s.civ, s.region)
        };
        // Cities in the forest build all in wood and burn worse.
        let wooded = self.world.regions[region as usize].biome == biome::FOREST;
        let loss = self.dice.fires.range(0.03, 0.07) * if wooded { 1.5 } else { 1.0 };
        let mut tally = BTreeMap::new();
        let dead = self.harm(region, loss, &mut tally);
        let slot = region as usize;
        self.ruin[slot] = (self.ruin[slot] + 0.25).min(0.8);
        self.disasters.burned.insert(town, year);
        let realm = self.civ(civ).name.clone();
        let lost = count(dead);
        let text = match self.dice.fires.below(4) {
            0 => format!("A great fire swept through {name} in *{realm}*, and {lost} died."),
            1 => format!(
                "{name} burned for three days; *{realm}* lost {lost} and half the old town."
            ),
            2 => format!(
                "Fire ran through the timber streets of {name}, killing {lost} in *{realm}*."
            ),
            _ => format!(
                "The great fire of {name} left {lost} of *{realm}* dead and the market in ash."
            ),
        };
        self.log(event::DISASTER, &[civ], region, dead >= 20_000.0, text);
        self.set_last_why(0, "crowded timber houses and open hearths");
    }

    // ---- Names and words ----

    fn civ_names(&self, civs: &[u16]) -> String {
        let names: Vec<String> = civs
            .iter()
            .map(|&id| format!("*{}*", self.civ(id).name))
            .collect();
        match names.as_slice() {
            [] => String::new(),
            [one] => one.clone(),
            [rest @ .., last] => format!("{} and {last}", rest.join(", ")),
        }
    }

    /// Living civs that lost the most, worst first.
    fn worst_hit(&self, tally: &BTreeMap<u16, f64>, most: usize) -> Vec<u16> {
        let mut list: Vec<(u16, f64)> = tally
            .iter()
            .filter(|&(&civ, &dead)| civ != 0 && dead >= 1.0 && self.is_alive(civ))
            .map(|(&civ, &dead)| (civ, dead))
            .collect();
        list.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
        list.into_iter().take(most).map(|(civ, _)| civ).collect()
    }

    /// Logs the first wording that fits, naming as many civs as the line has room for.
    fn report(
        &mut self,
        civs: &[u16],
        region: u16,
        major: bool,
        make: impl Fn(&str) -> String,
    ) -> Option<u32> {
        let civs = &civs[..civs.len().min(3)];
        for named in (1..=civs.len()).rev() {
            let text = make(&self.civ_names(&civs[..named]));
            if text.chars().count() <= 120 {
                return Some(self.log(event::DISASTER, &civs[..named], region, major, text));
            }
        }
        None
    }

    /// Moves people out of a region and counts the dead against its owner.
    fn harm(&mut self, region: u16, loss: f64, tally: &mut BTreeMap<u16, f64>) -> f64 {
        let slot = region as usize;
        let dead = self.people[slot] * loss.clamp(0.0, 0.9);
        self.people[slot] -= dead;
        let owner = self.owner[slot];
        if owner != 0 {
            *tally.entry(owner).or_default() += dead;
        }
        dead
    }

    // ---- Volcanoes ----

    fn fade_pests(&mut self) {
        for region in 1..self.owner.len() {
            if self.disasters.pest_left[region] > 0 {
                self.disasters.pest_left[region] -= 1;
                if self.disasters.pest_left[region] == 0 {
                    self.disasters.pest_food[region] = 1.0;
                }
            }
        }
    }

    fn fade_cattle(&mut self) {
        for region in 1..self.owner.len() {
            if self.disasters.cattle_left[region] > 0 {
                self.disasters.cattle_left[region] -= 1;
                if self.disasters.cattle_left[region] == 0 {
                    self.disasters.cattle_food[region] = 1.0;
                }
            }
        }
    }

    fn fade_ash(&mut self) {
        for region in 1..self.owner.len() {
            if self.disasters.ash_left[region] > 0 {
                self.disasters.ash_left[region] -= 1;
                if self.disasters.ash_left[region] == 0 {
                    self.disasters.ash_food[region] = 1.0;
                    self.set_state(region as u16, land_state::ASH, false);
                }
            }
        }
    }

    fn wake_volcanoes(&mut self) {
        let due = self.disasters.great.first().copied();
        if let Some((year, radius)) = due
            && self.year >= year
        {
            self.disasters.great.remove(0);
            let index = self
                .dice
                .disasters
                .below(self.disasters.volcanoes.len() as u32);
            self.erupt(index as usize, Some(radius));
        }
        if self.year >= self.disasters.next_wake {
            self.disasters.next_wake = self.year + self.dice.disasters.between(150, 500);
            let index = self
                .dice
                .disasters
                .below(self.disasters.volcanoes.len() as u32);
            self.erupt(index as usize, None);
        }
    }

    /// `great` is the ash radius of a great eruption.
    fn erupt(&mut self, index: usize, great: Option<f64>) {
        let (site, center) = self.disasters.volcanoes[index];
        let dice = &mut self.dice.disasters;
        let (radius, core, years) = match great {
            Some(radius) => (radius, dice.range(0.55, 0.85), 3 + dice.below(6) as u8),
            None => (
                dice.range(10.0, 17.0),
                dice.range(0.25, 0.5),
                1 + dice.below(2) as u8,
            ),
        };
        let mut tally = BTreeMap::new();
        let mut near: Vec<u16> = Vec::new();
        for region in 1..self.owner.len() as u16 {
            let reach = self.distance(center, region) / radius;
            if reach > 1.0 {
                continue;
            }
            let slot = region as usize;
            self.harm(region, core * (1.0 - reach), &mut tally);
            self.ruin[slot] = (self.ruin[slot] + 0.3 * (1.0 - reach)).min(0.8);
            let food = 1.0 - 0.65 * (1.0 - reach);
            let state = &mut self.disasters;
            state.ash_food[slot] = if state.ash_left[slot] > 0 {
                state.ash_food[slot].min(food)
            } else {
                food
            };
            state.ash_left[slot] = state.ash_left[slot].max(years);
            self.set_state(region, land_state::ASH, true);
            if reach < 0.3 && self.settled[slot] != 0 {
                near.push(region);
            }
        }
        let mut lost = Vec::new();
        if great.is_some() {
            for region in near {
                let town = self.settled[region as usize];
                if self.dice.disasters.chance(0.5) && self.bury(town) {
                    lost.push(self.settlements[town as usize].name.clone());
                }
            }
        }
        let civs = self.worst_hit(&tally, 3);
        let volcano = self.sites[site as usize].name.clone();
        let place = self.region_name(center).to_owned();
        let owner = self.owner[center as usize];
        let (shown, major) = match great {
            Some(_) => (civs, true),
            None if owner != 0 && tally.get(&owner).is_some_and(|&d| d > 1_500.0) => {
                (vec![owner], false)
            }
            None => (Vec::new(), false),
        };
        if shown.is_empty() {
            return;
        }
        let variant = self.dice.disasters.below(3);
        let town = lost.first().cloned();
        let event = self.report(&shown, center, major, |names| {
            let mut text = match (great.is_some(), variant) {
                (true, 0) => format!(
                    "{volcano} erupted, and ash darkened the sky over {names} for {years} years."
                ),
                (true, 1) => {
                    format!("The eruption of {volcano} buried the fields of {names} in ash.")
                }
                (true, _) => format!(
                    "{volcano} blew itself apart, and ash fell on {names} for {years} years."
                ),
                (false, 0) => format!("{volcano} woke and burned its slopes in {names}."),
                (false, 1) => format!("{volcano} erupted, and ash fell on {place} in {names}."),
                (false, _) => format!("Fire and ash from {volcano} struck {place} in {names}."),
            };
            if let Some(town) = &town {
                let more = format!(" {town} was buried.");
                if text.chars().count() + more.chars().count() <= 120 {
                    text.push_str(&more);
                }
            }
            text
        });
        if event.is_some() {
            self.set_last_why(0, "pressure under the mountain broke loose");
        }
        if let (Some(event), Some(radius)) = (event, great)
            && radius >= self.disasters.greatest
        {
            self.mark_epoch(event);
        }
    }

    /// The year of the next great eruption or plague, and whether it is a plague.
    pub fn next_great_disaster(&self) -> Option<(i32, bool)> {
        let state = &self.disasters;
        let fire = state.great.iter().map(|g| (g.0, false));
        let plague = state
            .great_plagues
            .iter()
            .chain(&state.pandemics)
            .map(|&year| (year, true));
        fire.chain(plague).filter(|g| g.0 > self.year).min()
    }

    /// Ends the sickness in one region.
    pub fn cure(&mut self, region: u16) {
        let slot = region as usize;
        if self.disasters.sick_left[slot] > 0 {
            self.disasters.sick_left[slot] = 1;
            self.disasters.rate[slot] = 0.0;
        }
    }

    /// Starts a serious outbreak at the home of a civ. False if it cannot take hold.
    pub fn send_plague(&mut self, civ: u16) -> bool {
        let origin = self.civ(civ).home;
        self.can_catch(origin)
            && self.start_plague_at(
                origin,
                if self.civ(civ).age >= age::MODERN {
                    MODERN
                } else {
                    GREAT
                },
            )
    }

    /// Ends a settlement unless it is the last seat of a realm. False if it stands.
    fn bury(&mut self, town: u16) -> bool {
        let civ = self.settlements[town as usize].civ;
        if self.civ(civ).stage == stage::TRIBE {
            return false;
        }
        if self.civ(civ).capital == town {
            // Hide the town from the search for a new capital.
            self.settlements[town as usize].ended = Some(self.year);
            let moved = self.move_capital(civ);
            self.settlements[town as usize].ended = None;
            if !moved {
                return false;
            }
        }
        self.end_settlement(town);
        true
    }

    // ---- Earthquakes and tsunamis ----

    /// An earthquake where plates meet, or a wave along the coast.
    fn shake(&mut self, quake: bool) {
        let pool = if quake {
            &self.disasters.faults
        } else {
            &self.disasters.coasts
        };
        if pool.is_empty() {
            return;
        }
        let center = *self.dice.disasters.pick(pool);
        let dice = &mut self.dice.disasters;
        let (radius, base) = if quake {
            (dice.range(18.0, 32.0), dice.range(0.03, 0.15))
        } else {
            (dice.range(25.0, 60.0), dice.range(0.05, 0.25))
        };
        let mut tally = BTreeMap::new();
        let mut hit: BTreeMap<u16, u32> = BTreeMap::new();
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            let reach = self.distance(center, region) / radius;
            let on_coast = self.world.regions[slot].coast;
            if reach > 1.0 || (!quake && !on_coast) || self.people[slot] < 1.0 {
                continue;
            }
            let owner = self.owner[slot];
            // Later ages build better, so fewer die.
            let sturdy = if owner == 0 {
                1.0
            } else {
                (1.0 - 0.12 * f64::from(self.civ(owner).age)).max(0.25)
            };
            self.harm(region, base * (1.0 - 0.6 * reach) * sturdy, &mut tally);
            self.ruin[slot] = (self.ruin[slot] + 0.2 * (1.0 - 0.6 * reach)).min(0.8);
            if owner != 0 {
                *hit.entry(owner).or_default() += 1;
            }
        }
        // Richer realms have more to lose.
        let mut costly = false;
        for (&civ, &regions) in &hit {
            let share =
                (f64::from(regions) / f64::from(self.civ(civ).regions.max(1)) * 5.0).min(1.0);
            let by = (0.02 + 0.02 * f64::from(self.civ(civ).age)) * share;
            let until = self.year + 6;
            let entry = self.disasters.hurt.entry(civ).or_insert((until, 1.0));
            *entry = (until, entry.1.min(1.0 - by).max(0.85));
            costly |= by > 0.04;
        }
        let total: f64 = tally.values().sum();
        let civs = self.worst_hit(&tally, 2);
        if civs.is_empty() || (total < 1_500.0 && !costly) {
            return;
        }
        let place = self.region_name(center).to_owned();
        let late = self.civ(civs[0]).age >= age::SAIL;
        let lost = count(total);
        let variant = self.dice.disasters.below(3);
        let told = self.report(&civs, center, false, |names| match (quake, late, variant) {
            (true, false, 0) => format!("An earthquake shook {place}, and {lost} died in {names}."),
            (true, false, 1) => {
                format!("The ground split near {place}, and {names} buried {lost}.")
            }
            (true, false, _) => {
                format!("A great shaking brought down the roofs of {place} in {names}.")
            }
            (true, true, 0) => {
                format!("An earthquake at {place} killed {lost} in {names} and ruined much trade.")
            }
            (true, true, 1) => {
                format!("A quake hit {place}. {names} counted {lost} dead and ruined works.")
            }
            (true, true, _) => {
                format!("The {place} quake wrecked the works of {names} and killed {lost}.")
            }
            (false, false, 0) => {
                format!("A great wave struck the coast at {place}, and {lost} drowned in {names}.")
            }
            (false, false, 1) => format!("The sea rose over {place}, drowning {lost} of {names}."),
            (false, false, _) => {
                format!("A wall of water came ashore at {place} and swept away {lost} of {names}.")
            }
            (false, true, 0) => {
                format!("A tsunami hit the coast at {place}. {names} lost {lost} and its harbors.")
            }
            (false, true, 1) => {
                format!("A tsunami wrecked the ports around {place}, and {names} lost {lost}.")
            }
            (false, true, _) => {
                format!("Waves tore through the harbors of {place}, drowning {lost} of {names}.")
            }
        });
        if told.is_some() {
            self.set_last_why(
                0,
                if quake {
                    "the plates of the earth slipped"
                } else {
                    "a quake beneath the sea"
                },
            );
        }
    }

    // ---- Locusts ----

    /// A swarm eats a stretch of countryside for a few years.
    fn swarm(&mut self) {
        let slots = self.owner.len() as u16;
        let mut center = 0;
        for _ in 0..8 {
            let region = 1 + self.dice.disasters.below(u32::from(slots) - 1) as u16;
            if self.people[region as usize] >= 200.0 {
                center = region;
                break;
            }
        }
        if center == 0 {
            return;
        }
        let dice = &mut self.dice.disasters;
        let radius = dice.range(18.0, 40.0);
        let years = dice.between(2, 4) as u8;
        let bite = dice.range(0.45, 0.75);
        let mut tally: BTreeMap<u16, f64> = BTreeMap::new();
        for region in 1..slots {
            let slot = region as usize;
            if self.people[slot] < 1.0 {
                continue;
            }
            let reach = self.distance(center, region) / radius;
            if reach > 1.0 {
                continue;
            }
            let left = &mut self.disasters.pest_left[slot];
            *left = (*left).max(years);
            let food = bite + (1.0 - bite) * reach;
            let now = &mut self.disasters.pest_food[slot];
            *now = now.min(food);
            let owner = self.owner[slot];
            if owner != 0 {
                *tally.entry(owner).or_default() += self.people[slot];
            }
        }
        let civs = self.worst_hit(&tally, 2);
        if civs.is_empty() {
            return;
        }
        let place = self.region_name(center).to_owned();
        let variant = self.dice.disasters.below(3);
        let told = self.report(&civs, center, false, |names| match variant {
            0 => format!("Locusts came to {place}, and the fields of {names} were eaten bare."),
            1 => format!("A swarm of locusts settled on {place}, and {names} lost the harvest."),
            _ => {
                format!("The crops around {place} were eaten by locusts, and {names} went hungry.")
            }
        });
        if told.is_some() {
            self.set_last_why(0, "warm wet years let the locusts breed");
        }
    }

    // ---- Cattle plagues ----

    /// Whether a region keeps herds on open pasture or horses.
    fn pastoral(&self, region: u16) -> bool {
        matches!(
            self.world.regions[region as usize].biome,
            biome::STEPPE | biome::GRASSLAND
        ) || self.holds(region, Good::Horses)
    }

    /// A cattle plague sickens the herds of a pastoral stretch for a few years.
    fn cattle_plague(&mut self) {
        let slots = self.owner.len() as u16;
        let centers: Vec<u16> = (1..slots)
            .filter(|&region| self.people[region as usize] >= 200.0 && self.pastoral(region))
            .collect();
        if centers.is_empty() {
            return;
        }
        let center = *self.dice.disasters.pick(&centers);
        let dice = &mut self.dice.disasters;
        let radius = dice.range(18.0, 36.0);
        let years = dice.between(2, 4) as u8;
        let bite = dice.range(0.45, 0.7);
        let mut tally: BTreeMap<u16, f64> = BTreeMap::new();
        for region in 1..slots {
            let slot = region as usize;
            if self.people[slot] < 1.0 || !self.pastoral(region) {
                continue;
            }
            let reach = self.distance(center, region) / radius;
            if reach > 1.0 {
                continue;
            }
            let left = &mut self.disasters.cattle_left[slot];
            *left = (*left).max(years);
            let food = bite + (1.0 - bite) * reach;
            let now = &mut self.disasters.cattle_food[slot];
            *now = now.min(food);
            let owner = self.owner[slot];
            if owner != 0 {
                *tally.entry(owner).or_default() += self.people[slot];
            }
        }
        let civs = self.worst_hit(&tally, 2);
        if civs.is_empty() {
            return;
        }
        let place = self.region_name(center).to_owned();
        let variant = self.dice.disasters.below(3);
        let told = self.report(&civs, center, false, |names| match variant {
            0 => format!("A cattle plague struck the herds of {names} near {place}."),
            1 => format!("Cattle plague spread through the herds of {names} around {place}."),
            _ => format!("The cattle plague reached {place}, and the herds of {names} sickened."),
        });
        if told.is_some() {
            self.set_last_why(0, "herds crowded together on shared pastures");
        }
    }

    // ---- Plagues ----

    fn can_catch(&self, region: u16) -> bool {
        let slot = region as usize;
        self.disasters.sick_left[slot] == 0 && self.disasters.immune_until[slot] <= self.year
    }

    fn start_plagues(&mut self) {
        if self
            .disasters
            .great_plagues
            .first()
            .is_some_and(|&y| self.year >= y)
            && self.start_plague(GREAT)
        {
            self.disasters.great_plagues.remove(0);
        }
        if self.furthest >= age::MODERN
            && self
                .disasters
                .pandemics
                .first()
                .is_some_and(|&y| self.year >= y)
            && self.start_plague(MODERN)
        {
            self.disasters.pandemics.remove(0);
        }
        // Small local outbreaks, too many and too minor for the log.
        if self.year % 3 == 0 && self.dice.disasters.chance(0.04) {
            self.start_plague(SMALL);
        }
    }

    /// The most crowded and developed region, or any middling one for a small outbreak.
    fn plague_origin(&mut self, kind: u8) -> Option<u16> {
        let slots = self.owner.len() as u16;
        let floor = match kind {
            SMALL => 400.0,
            GREAT => 1_200.0,
            _ => 20_000.0,
        };
        if kind == SMALL {
            for _ in 0..8 {
                let region = 1 + self.dice.disasters.below(u32::from(slots) - 1) as u16;
                if self.can_catch(region)
                    && self.owner[region as usize] != 0
                    && self.people[region as usize] >= floor
                {
                    return Some(region);
                }
            }
            return None;
        }
        let mut best: Option<(f64, u16)> = None;
        for region in 1..slots {
            let slot = region as usize;
            if !self.can_catch(region) || self.owner[slot] == 0 || self.people[slot] < floor {
                continue;
            }
            let crowd = self.people[slot] * (1.0 + f64::from(self.development[slot]) / 128.0);
            let score = crowd * self.dice.disasters.range(0.8, 1.2);
            if best.is_none_or(|(most, _)| score > most) {
                best = Some((score, region));
            }
        }
        best.map(|(_, region)| region)
    }

    /// 0789: half the great sicknesses are named for the place they started, such as
    /// "the Taliveth Fever", the rest for how they looked.
    fn plague_name(&mut self, bucket: u8, kind: u8, origin: u16) -> String {
        let (adjectives, nouns): (&[&str], &[&str]) = match (kind, bucket) {
            (MODERN, _) => (&PANDEMIC_ADJECTIVES, &PANDEMIC_NOUNS),
            (_, 0) => (&OLD_ADJECTIVES, &OLD_NOUNS),
            (_, 1) => (&MEDIEVAL_ADJECTIVES, &MEDIEVAL_NOUNS),
            _ => (&LATE_ADJECTIVES, &LATE_NOUNS),
        };
        let place = self.region_name(origin).to_owned();
        let short = !place.is_empty() && !place.contains(' ') && place.chars().count() <= 12;
        self.namer.special(|rng| {
            if short && rng.chance(0.5) {
                format!("the {place} {}", rng.pick(nouns))
            } else {
                format!("the {} {}", rng.pick(adjectives), rng.pick(nouns))
            }
        })
    }

    /// A small local outbreak that something other than travel caused, such as sickness from herds.
    pub fn outbreak_at(&mut self, region: u16) -> bool {
        self.can_catch(region) && self.start_plague_at(region, SMALL)
    }

    fn start_plague(&mut self, kind: u8) -> bool {
        let Some(origin) = self.plague_origin(kind) else {
            return false;
        };
        self.start_plague_at(origin, kind)
    }

    fn start_plague_at(&mut self, origin: u16, kind: u8) -> bool {
        let slot = origin as usize;
        // A tribe owns no land, but its camp can fall sick.
        let owner = self.owner[slot];
        let land = self.world.regions[slot].landmass;
        let (mut here, mut everywhere) = (0.0, 0.0);
        for region in 1..self.owner.len() {
            everywhere += self.people[region];
            if self.world.regions[region].landmass == land {
                here += self.people[region];
            }
        }
        let dice = &mut self.dice.disasters;
        let (loss, beta, longest, target) = match kind {
            SMALL => ((0.05, 0.2), 0.12, 2, here * dice.range(0.003, 0.018)),
            GREAT => ((0.10, 0.35), 0.5, 3, here * dice.range(0.10, 0.30)),
            _ => ((0.01, 0.03), 0.9, 2, everywhere * dice.range(0.01, 0.03)),
        };
        // 1091: the plague slider scales how many a plague kills, never above nine in ten.
        let deadly = self.tuning.plagues;
        let (loss, target) = if deadly == 1.0 {
            (loss, target)
        } else {
            (
                ((loss.0 * deadly).min(0.9), (loss.1 * deadly).min(0.9)),
                target * deadly,
            )
        };
        let name = if kind == SMALL {
            String::new()
        } else {
            let bucket = match self.civ(owner).age {
                0..=1 => 0,
                2..=3 => 1,
                _ => 2,
            };
            self.plague_name(bucket, kind, origin)
        };
        self.disasters.serial += 1;
        let serial = self.disasters.serial;
        self.disasters.plagues.push(Plague {
            serial,
            name: name.clone(),
            kind,
            start: self.year,
            origin,
            beta,
            loss,
            longest,
            target,
            dead: 0.0,
            year_dead: 0.0,
            peak: 0.0,
            worst_told: false,
            stopped: false,
            sick: 0,
            regions: 0,
            civs: BTreeMap::new(),
        });
        let index = self.disasters.plagues.len() - 1;
        self.infect(origin, index);
        if kind != SMALL {
            self.tell_start(owner, origin, &name, kind);
        }
        true
    }

    fn tell_start(&mut self, owner: u16, origin: u16, name: &str, kind: u8) {
        let place = self.region_name(origin).to_owned();
        let word = match self.civ(owner).age {
            _ if kind == MODERN => "epidemic",
            0..=1 => "sickness",
            2..=3 => "plague",
            _ => "epidemic",
        };
        let article = if word == "epidemic" { "An" } else { "A" };
        let lower = if word == "epidemic" { "an" } else { "a" };
        let variant = self.dice.disasters.below(3);
        let name = name.to_owned();
        let told = self.report(&[owner], origin, true, |names| match variant {
            0 => format!("{article} {word}, {name}, broke out in {place} in {names}."),
            1 => format!(
                "{article} {word} called {name} began in {place}, and {names} felt it first."
            ),
            _ => format!(
                "In {place}, {name} took hold as {lower} {word} among the people of {names}."
            ),
        });
        if let Some(event) = told {
            let serial = self.disasters.serial;
            self.trace_set(trace::PLAGUE, u32::from(serial), event);
            self.set_why(event, 0, "bad water and crowded towns");
        }
    }

    fn infect(&mut self, region: u16, index: usize) {
        let slot = region as usize;
        let (serial, loss, longest, kind) = {
            let p = &self.disasters.plagues[index];
            (p.serial, p.loss, p.longest, p.kind)
        };
        let owner = self.owner[slot];
        let dice = &mut self.dice.disasters;
        let years = dice.between(1, i32::from(longest));
        let mut total = dice.range(loss.0, loss.1);
        let knowledge = if owner == 0 {
            self.knowledge[slot]
        } else {
            self.civ(owner).knowledge
        };
        if kind != MODERN && knowledge >= VACCINES {
            total *= 0.15;
        }
        total *= self.livelihood_mercy(region);
        let state = &mut self.disasters;
        state.sick_left[slot] = years as u8;
        state.sick_by[slot] = serial;
        state.rate[slot] = 1.0 - libm::pow(1.0 - total, 1.0 / f64::from(years));
        let plague = &mut state.plagues[index];
        plague.sick += 1;
        plague.regions += 1;
        if owner != 0 {
            plague.civs.entry(owner).or_default();
        }
        self.set_state(region, land_state::PLAGUE, true);
    }

    fn run_plagues(&mut self) {
        if self.disasters.plagues.is_empty() {
            return;
        }
        self.sicken_and_heal();
        let (partners, roads) = self.links();
        let mut newly: Vec<(u16, usize, u16, &'static str)> = Vec::new();
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            if self.disasters.sick_left[slot] == 0 {
                continue;
            }
            let serial = self.disasters.sick_by[slot];
            let index = self
                .disasters
                .plagues
                .iter()
                .position(|p| p.serial == serial);
            let Some(index) = index.filter(|&i| !self.disasters.plagues[i].stopped) else {
                continue;
            };
            let mut targets = self.world.regions[slot].neighbors.clone();
            targets.extend(&self.world.regions[slot].sea_links);
            if let Some(homes) = partners.get(&self.owner[slot]) {
                targets.extend(homes);
            }
            if let Some(ends) = roads.get(&region) {
                targets.extend(ends);
            }
            let beta = self.disasters.plagues[index].beta;
            let kind = self.disasters.plagues[index].kind;
            for target in targets {
                let there = target as usize;
                if !self.can_catch(target) || self.people[there] < 30.0 {
                    continue;
                }
                let crowded = (self.people[there] / self.capacity(target)).min(1.0);
                let mut odds = beta * (0.2 + 0.8 * crowded);
                if kind != MODERN && self.owner_knowledge(target) >= VACCINES {
                    odds *= 0.3;
                }
                odds *= self.livelihood_shield(target);
                if self.dice.disasters.chance(odds) {
                    let how = self.way_in(region, target, &partners, &roads);
                    newly.push((target, index, region, how));
                }
            }
        }
        for (region, index, from, how) in newly {
            if self.can_catch(region) {
                let owner = self.owner[region as usize];
                let fresh = owner != 0
                    && self.disasters.plagues[index].kind != SMALL
                    && self.disasters.plagues[index].civs.len() < 5
                    && !self.disasters.plagues[index].civs.contains_key(&owner);
                self.infect(region, index);
                if fresh {
                    self.tell_arrival(index, owner, from, how);
                }
            }
        }
        self.fly_pandemics();
        self.end_the_old();
    }

    /// How a sickness got from one region to another, in a few words.
    fn way_in(
        &self,
        from: u16,
        to: u16,
        partners: &BTreeMap<u16, Vec<u16>>,
        roads: &BTreeMap<u16, Vec<u16>>,
    ) -> &'static str {
        let land = &self.world.regions[from as usize];
        if land.neighbors.contains(&to) {
            "across the border"
        } else if land.sea_links.contains(&to) {
            "by the sea road"
        } else if roads.get(&from).is_some_and(|ends| ends.contains(&to)) {
            "along the trade road"
        } else if partners
            .get(&self.owner[from as usize])
            .is_some_and(|homes| homes.contains(&to))
        {
            "with trade goods"
        } else {
            "by the roads"
        }
    }

    /// A sickness reaches a realm it had not touched.
    fn tell_arrival(&mut self, index: usize, owner: u16, from: u16, how: &str) {
        let plague = &self.disasters.plagues[index];
        let (title, serial) = (capital(&plague.name), plague.serial);
        // 0787: before anyone knows of germs, the carriers people see are rats and fleas.
        let old = plague.kind != MODERN;
        let source = self.region_name(from).to_owned();
        let region = self.civ(owner).home;
        let variant = self.dice.disasters.below(3);
        let told = self.report(&[owner], region, false, |names| match (variant, how) {
            (2, "by the sea road") if old => {
                format!("{title} came ashore in {names} with the rats in the ships' holds.")
            }
            (2, "with trade goods" | "along the trade road") if old => {
                format!("{title} reached {names} in the fleas of traders' bales and furs.")
            }
            (0, _) => format!("{title} reached {names}, and its towns filled with the sick."),
            (1, _) => format!("{names} caught {title}, and the dead went into the ground."),
            _ => format!("{title} crossed into {names}."),
        });
        if let Some(event) = told {
            let start = self.trace_of(trace::PLAGUE, u32::from(serial), 400);
            let why = crate::war::fit(&format!("it came {how} from "), &source);
            self.set_why(event, start, &why);
        }
    }

    fn owner_knowledge(&self, region: u16) -> f64 {
        match self.owner[region as usize] {
            0 => self.knowledge[region as usize],
            owner => self.civ(owner).knowledge,
        }
    }

    /// Deaths for every sick region, and the end of sickness.
    fn sicken_and_heal(&mut self) {
        for region in 1..self.owner.len() {
            if self.disasters.sick_left[region] == 0 {
                continue;
            }
            let lost = self.people[region] * self.disasters.rate[region];
            self.people[region] -= lost;
            let owner = self.owner[region];
            let serial = self.disasters.sick_by[region];
            let state = &mut self.disasters;
            let found = state.plagues.iter().position(|p| p.serial == serial);
            state.sick_left[region] -= 1;
            let over = state.sick_left[region] == 0;
            if let Some(plague) = found.map(|i| &mut state.plagues[i]) {
                plague.dead += lost;
                plague.year_dead += lost;
                if owner != 0 {
                    *plague.civs.entry(owner).or_default() += lost;
                }
                plague.sick -= u32::from(over);
            }
            if over {
                self.disasters.immune_until[region] =
                    self.year + self.dice.disasters.between(50, 70);
                self.set_state(region as u16, land_state::PLAGUE, false);
            }
        }
    }

    /// Where trade carries a sickness: the homes of partners, and ends of open routes.
    fn links(&self) -> (BTreeMap<u16, Vec<u16>>, BTreeMap<u16, Vec<u16>>) {
        let mut partners: BTreeMap<u16, Vec<u16>> = BTreeMap::new();
        for (&(a, b), pact) in &self.pacts {
            if pact.status == status::TRADE || pact.status == status::ALLIED {
                partners.entry(a).or_default().push(self.civ(b).home);
                partners.entry(b).or_default().push(self.civ(a).home);
            }
        }
        let mut roads: BTreeMap<u16, Vec<u16>> = BTreeMap::new();
        for route in self
            .routes
            .routes
            .iter()
            .filter(|r| r.id != 0 && r.closed_year.is_none())
        {
            let (from, to) = (
                self.settlements[route.from as usize].region,
                self.settlements[route.to as usize].region,
            );
            roads.entry(from).or_default().push(to);
            roads.entry(to).or_default().push(from);
        }
        (partners, roads)
    }

    /// Modern pandemics hop to far cities by air.
    fn fly_pandemics(&mut self) {
        let Some(index) = self.disasters.plagues.iter().position(|p| p.kind == MODERN) else {
            return;
        };
        if self.disasters.plagues[index].stopped {
            return;
        }
        for _ in 0..3 {
            let region = 1 + self.dice.disasters.below(self.owner.len() as u32 - 1) as u16;
            let slot = region as usize;
            if self.development[slot] > 120
                && self.can_catch(region)
                && self.people[slot] >= 30.0
                && self.dice.disasters.chance(0.5)
            {
                self.infect(region, index);
            }
        }
    }

    /// Stops spreading plagues that have killed enough, and ends those with no sick left.
    fn end_the_old(&mut self) {
        let mut index = 0;
        while index < self.disasters.plagues.len() {
            let year = self.year;
            let plague = &mut self.disasters.plagues[index];
            plague.stopped |= plague.dead >= plague.target;
            // Pandemics burn out on their own after a few years.
            plague.stopped |= plague.kind == MODERN && year - plague.start > 6;
            let (kind, toll) = (plague.kind, plague.year_dead);
            let passed = toll < 0.7 * plague.peak && !plague.worst_told && plague.peak > 0.0;
            plague.peak = plague.peak.max(toll);
            plague.year_dead = 0.0;
            self.disasters.decade_dead += toll;
            if kind != SMALL && passed {
                plague.worst_told = true;
                self.tell_worst(index);
            }
            if self.disasters.plagues[index].sick == 0 {
                let plague = self.disasters.plagues.remove(index);
                if plague.kind != SMALL {
                    self.tell_end(&plague);
                }
                continue;
            }
            index += 1;
        }
    }

    fn tell_worst(&mut self, index: usize) {
        let plague = &self.disasters.plagues[index];
        let (name, dead, tally) = (plague.name.clone(), plague.dead, plague.civs.clone());
        let civs = self.worst_hit(&tally, 3);
        if civs.is_empty() {
            return;
        }
        let (title, lost) = (capital(&name), count(dead));
        let variant = self.dice.disasters.below(3);
        let region = self.civ(civs[0]).home;
        let serial = plague.serial;
        let told = self.report(&civs, region, false, |names| match variant {
            0 => format!("{title} reached its height in {names}, with {lost} dead."),
            1 => format!("The dead of {name} numbered {lost} by now, mostly in {names}."),
            _ => format!("Burial pits filled across {names} as {name} peaked."),
        });
        if let Some(event) = told {
            let start = self.trace_of(trace::PLAGUE, u32::from(serial), 400);
            self.set_why(
                event,
                start,
                "the sickness spread faster than the dead were buried",
            );
        }
    }

    fn tell_end(&mut self, plague: &Plague) {
        let civs = self.worst_hit(&plague.civs, 3);
        if civs.is_empty() {
            return;
        }
        if plague.kind == GREAT {
            for &civ in &civs {
                let share = plague.civs[&civ] / self.civ(civ).population.max(1.0);
                if share > 0.03 {
                    let bonus = 1.05 + (share * 0.25).min(0.05);
                    self.disasters.boom.insert(civ, (self.year + 50, bonus));
                }
            }
        }
        let (title, name, lost) = (
            capital(&plague.name),
            plague.name.clone(),
            count(plague.dead),
        );
        let variant = self.dice.disasters.below(3);
        let region = self.civ(civs[0]).home;
        let told = self.report(&civs, region, plague.kind == GREAT, |names| match variant {
            0 => {
                format!("{title} burned out after killing {lost} people, most of them in {names}.")
            }
            1 => format!("{title} ended at last. {names} had lost {lost} in all."),
            _ => format!("After {lost} deaths, {name} faded, and {names} counted its graves."),
        });
        if let Some(event) = told {
            let start = self.trace_of(trace::PLAGUE, u32::from(plague.serial), 400);
            self.set_why(event, start, "few were left to catch it");
        }
    }

    // ---- What the rest of the world sees ----

    fn measure_unrest(&mut self) {
        let civs = self.civs.len();
        self.disasters.unrest.resize(civs, 0.0);
        let mut afflicted = vec![0u32; civs];
        for region in 1..self.owner.len() {
            let owner = self.owner[region] as usize;
            if self.disasters.sick_left[region] > 0
                || self.disasters.ash_left[region] > 0
                || self.disasters.pest_left[region] > 0
                || self.disasters.cattle_left[region] > 0
            {
                afflicted[owner] += 1;
            }
        }
        for id in 1..civs {
            let share = f64::from(afflicted[id]) / f64::from(self.civs[id].regions.max(1));
            let unrest = &mut self.disasters.unrest[id];
            *unrest = *unrest * 0.9 + share;
            if *unrest < 0.01 {
                *unrest = 0.0;
            }
        }
        let year = self.year;
        let alive: Vec<u16> = self.alive.clone();
        self.disasters
            .boom
            .retain(|civ, (until, _)| *until > year && alive.contains(civ));
        self.disasters
            .hurt
            .retain(|civ, (until, _)| *until > year && alive.contains(civ));
    }

    pub fn disasters_effect(&self, civ: u16) -> Effect {
        let state = &self.disasters;
        let unrest = state.unrest.get(civ as usize).copied().unwrap_or(0.0);
        let boom = state.boom.get(&civ).map_or(1.0, |b| b.1);
        let hurt = state.hurt.get(&civ).map_or(1.0, |b| b.1);
        Effect {
            stability: -0.2 * (unrest / 3.0).min(1.0),
            wealth: boom * hurt,
            ..Effect::NONE
        }
    }

    /// Multiplies what a region gives. 1 is neutral.
    /// Regions of the volcanoes, in the order they were made.
    pub fn volcano_regions(&self) -> Vec<u16> {
        self.disasters.volcanoes.iter().map(|v| v.1).collect()
    }

    /// Regions and names of the volcanoes.
    pub fn volcano_names(&self) -> Vec<(u16, String)> {
        let list = &self.disasters.volcanoes;
        list.iter()
            .map(|&(site, region)| (region, self.sites[site as usize].name.clone()))
            .collect()
    }

    /// Years of ash still to lie on a region.
    pub fn ash_years_left(&self, region: u16) -> u8 {
        self.disasters
            .ash_left
            .get(region as usize)
            .copied()
            .unwrap_or(0)
    }

    pub fn disasters_food(&self, region: u16) -> f64 {
        let slot = region as usize;
        let ash = self.disasters.ash_food.get(slot).copied().unwrap_or(1.0);
        let pest = self.disasters.pest_food.get(slot).copied().unwrap_or(1.0);
        let cattle = self.disasters.cattle_food.get(slot).copied().unwrap_or(1.0);
        ash * pest * cattle
    }
}
