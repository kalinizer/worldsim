//! Ocean crossings, overseas colonies, contact shock and independence.
//!
//! A realm only knows the landmasses it owns land on, its neighbors' land and what
//! trade partners tell it. From the Sail age it sends ships to the rest. Colonies
//! start as land of the mother realm on another landmass, later become realms that
//! still answer to her (`overlord`), and at last break free.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    contract::{age, event, person_kind, size, stage, status},
    effects::Effect,
    hash::StateHasher,
    history::{Civ, History, trace},
};

/// Years a colony must stand before war or disaster can cut it off.
const COLONY_MATURES: i32 = 10;
/// Years a lost colony stays out of contact before ships find it again.
const LOST_YEARS: i32 = 200;
/// Cap on colonies out of contact at once, so the story stays rare.
const MAX_LOST: usize = 3;
/// Years an empty land must lie forgotten before a realm can find it again.
const FORGOTTEN_YEARS: i32 = 100;
/// Cap on forgotten lands remembered at once, so the story stays rare.
const MAX_FORGOTTEN: usize = 4;
/// Regions a finder claims around the old heart of a forgotten land.
const CLAIMED_REGIONS: usize = 3;
/// Yearly chance that a realm able to reach a forgotten land finds it.
const FIND_CHANCE: f64 = 0.02;

/// Overseas land of one realm, still part of it.
pub struct Colony {
    pub mother: u16,
    pub land: u16,
    /// Region of the first settlement.
    pub seat: u16,
    pub founded: i32,
    /// Regions it must hold before it can stand alone.
    pub need: u32,
}

/// A colony cut off from its mother by war or disaster, waiting to be found again.
struct LostColony {
    mother: u16,
    land: u16,
    seat: u16,
    founded: i32,
    need: u32,
    since: i32,
}

/// A land whose people are gone and whom no one remembers, waiting to be found.
struct ForgottenLand {
    /// The dead people.
    civ: u16,
    /// Their old town, which may rise again.
    town: u16,
    /// Region of that town.
    seat: u16,
    land: u16,
    culture: u8,
    faith: u16,
    /// What the old people knew when the last of them ended.
    knowledge: f64,
    /// Year the last of them was gone.
    since: i32,
}

/// A colony that became a realm of its own but still answers to its mother.
pub struct Subject {
    pub child: u16,
    pub mother: u16,
    pub since: i32,
    pub home_land: u16,
}

/// A sickness that follows the first ships to a land that never met the world.
pub struct Plague {
    pub land: u16,
    pub until: i32,
    /// Share of the people lost each year.
    pub rate: f64,
    pub victims: Vec<u16>,
}

#[derive(Default)]
pub struct VoyageState {
    /// Landmasses each civ knows, as bits.
    known: BTreeMap<u16, u64>,
    /// Pairs of landmasses (lower first) whose peoples have met.
    met: BTreeSet<(u16, u16)>,
    colonies: Vec<Colony>,
    lost: Vec<LostColony>,
    /// Empty lands whose people are gone, waiting to be found.
    forgotten: Vec<ForgottenLand>,
    /// Dead peoples already watched or found, so each is remembered only once.
    noted: BTreeSet<u16>,
    subjects: Vec<Subject>,
    plagues: Vec<Plague>,
    /// Civs that learn faster until the given year, after meeting a stronger people.
    catching_up: BTreeMap<u16, i32>,
    crossed: bool,
    lost_ships: u32,
    scrambled: BTreeSet<u16>,
    /// Landmasses some ship has reached already. Later arrivals are not news.
    found: BTreeSet<u16>,
}

impl VoyageState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        for (&civ, &mask) in &self.known {
            hasher.u16(civ);
            hasher.u128(u128::from(mask));
        }
        for &(a, b) in &self.met {
            hasher.u16(a);
            hasher.u16(b);
        }
        for c in &self.colonies {
            hasher.u16(c.mother);
            hasher.u16(c.land);
            hasher.u16(c.seat);
            hasher.i32(c.founded);
            hasher.u32(c.need);
        }
        for c in &self.lost {
            hasher.u16(c.mother);
            hasher.u16(c.land);
            hasher.u16(c.seat);
            hasher.i32(c.founded);
            hasher.u32(c.need);
            hasher.i32(c.since);
        }
        for f in &self.forgotten {
            hasher.u16(f.civ);
            hasher.u16(f.town);
            hasher.u16(f.seat);
            hasher.u16(f.land);
            hasher.bytes(&[f.culture]);
            hasher.u16(f.faith);
            hasher.f64(f.knowledge);
            hasher.i32(f.since);
        }
        for &civ in &self.noted {
            hasher.u16(civ);
        }
        for s in &self.subjects {
            hasher.u16(s.child);
            hasher.u16(s.mother);
            hasher.i32(s.since);
            hasher.u16(s.home_land);
        }
        for p in &self.plagues {
            hasher.u16(p.land);
            hasher.i32(p.until);
            hasher.u128(u128::from(p.rate.to_bits()));
            for &v in &p.victims {
                hasher.u16(v);
            }
        }
        for (&civ, &year) in &self.catching_up {
            hasher.u16(civ);
            hasher.i32(year);
        }
        hasher.bytes(&[u8::from(self.crossed)]);
        hasher.u32(self.lost_ships);
        for &land in self.scrambled.iter().chain(&self.found) {
            hasher.u16(land);
        }
    }
}

fn bit(land: u16) -> u64 {
    if land < 64 { 1 << land } else { 0 }
}

/// Distance as ships feel it: shorter with the current, longer against it. `toward` is the
/// way they go, in map cells (east, south).
fn sailed(distance: f64, current: (f64, f64), toward: (f64, f64)) -> f64 {
    let ((east, north), (dx, dy)) = (current, toward);
    let span = (dx * dx + dy * dy).sqrt().max(1.0);
    // Map rows run south, so a step north is a negative dy.
    let along = (dx * east - dy * north) / span;
    distance * (1.0 - 0.25 * along)
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_voyages(&mut self) {}

    /// Runs every year.
    pub fn sail_out(&mut self) {
        if self.year % 5 == 0 {
            self.learn_the_world();
            self.forget_lands();
        }
        self.free_orphans();
        self.keep_the_peace();
        self.spread_plagues();
        if self.furthest < age::SAIL {
            self.find_forgotten_lands();
            return;
        }
        for id in self.realms() {
            if self.is_alive(id) {
                self.send_ships(id);
                self.plant_colony(id);
            }
        }
        self.grow_colonies();
        self.lose_colonies();
        self.raise_colonies();
        self.find_lost_colonies();
        self.find_forgotten_lands();
        self.restless_subjects();
    }

    pub fn voyages_effect(&self, civ: u16) -> Effect {
        let mut effect = Effect::NONE;
        let state = &self.voyages;
        if state.plagues.iter().any(|p| p.victims.contains(&civ)) {
            effect.stability -= 0.14;
        }
        if let Some(&until) = state.catching_up.get(&civ) {
            let left = f64::from((until - self.year).max(0)) / 60.0;
            effect.learning *= 1.0 + 0.4 * left.min(1.0);
        } else if self.civ(civ).knowledge < 2.0
            && state.known.get(&civ).is_some_and(|m| m.count_ones() <= 1)
            && self.contacts_of(civ).is_empty()
        {
            effect.learning *= 0.9;
        }
        let colonies = state.colonies.iter().filter(|c| c.mother == civ).count();
        effect.wealth *= 1.0 + 0.03 * colonies.min(3) as f64;
        effect
    }

    // ---- The known world ----

    fn land_of(&self, region: u16) -> u16 {
        self.world.regions[region as usize].landmass
    }

    fn learn_the_world(&mut self) {
        let mut own: BTreeMap<u16, u64> = BTreeMap::new();
        for region in 1..self.owner.len() {
            let owner = self.owner[region];
            if owner != 0 {
                *own.entry(owner).or_insert(0) |= bit(self.land_of(region as u16));
            }
        }
        let realms = self.realms();
        for &id in &realms {
            let mut mask = self.voyages.known.get(&id).copied().unwrap_or(0);
            mask |= own.get(&id).copied().unwrap_or(0);
            let mut seen = mask;
            for other in self.contacts_of(id) {
                let theirs = own.get(&other).copied().unwrap_or(0);
                mask |= theirs;
                seen |= theirs;
                let partner = matches!(
                    self.status_between(id, other),
                    status::TRADE | status::ALLIED
                );
                let told = self.voyages.known.get(&other).copied().unwrap_or(0) & !mask;
                if partner && told != 0 && self.dice.voyages.chance(0.1) {
                    mask |= told.isolate_lowest_one();
                }
            }
            self.voyages.known.insert(id, mask);
            for a in 1..64u16 {
                for b in a + 1..64u16 {
                    if seen & bit(a) != 0 && seen & bit(b) != 0 {
                        self.voyages.met.insert((a, b));
                    }
                }
            }
        }
        let alive = self.alive.clone();
        self.voyages.known.retain(|id, _| alive.contains(id));
    }

    // ---- Ships ----

    /// Per landmass: the coastal region nearest to `from`, with its distance.
    fn nearest_shores(&self, from: u16) -> BTreeMap<u16, (f64, u16)> {
        let mut shores: BTreeMap<u16, (f64, u16)> = BTreeMap::new();
        for region in 1..self.owner.len() as u16 {
            if !self.world.regions[region as usize].coast {
                continue;
            }
            let away = self.sailing_distance(from, region);
            let entry = shores.entry(self.land_of(region)).or_insert((away, region));
            if away < entry.0 {
                *entry = (away, region);
            }
        }
        shores
    }

    /// Distance as ships feel it: shorter with the current, longer against it.
    fn sailing_distance(&self, from: u16, to: u16) -> f64 {
        let (a, b) = (
            &self.world.regions[from as usize],
            &self.world.regions[to as usize],
        );
        let toward = (
            crate::plates::across(f64::from(a.x), f64::from(b.x)),
            f64::from(a.y) - f64::from(b.y),
        );
        let current = crate::worldgen::current(f64::from(a.x), f64::from(a.y));
        sailed(self.distance(from, to), current, toward)
    }

    fn send_ships(&mut self, id: u16) {
        let lucky = self.dice.voyages.chance(0.05);
        let civ = self.civ(id);
        if !lucky
            || civ.knowledge < 3.0
            || civ.stability < 0.3
            || civ.regions < 8
            || civ.overlord != 0
        {
            return;
        }
        let home = civ.home;
        let home_land = self.land_of(home);
        let mask = self.voyages.known.get(&id).copied().unwrap_or(0);
        let coastal = self
            .regions_of(id)
            .into_iter()
            .any(|r| self.world.regions[r as usize].coast);
        if !coastal {
            return;
        }
        let shores = self.nearest_shores(home);
        let target = shores
            .iter()
            .filter(|&(&land, _)| land != home_land && mask & bit(land) == 0)
            .min_by(|a, b| a.1.0.total_cmp(&b.1.0).then(a.0.cmp(b.0)))
            .map(|(&land, &(away, region))| (land, away, region));
        let Some((land, away, shore)) = target else {
            return;
        };
        let civ = self.civ(id);
        let ships = if civ.path == crate::contract::path::SHIPS {
            0.15
        } else {
            0.0
        };
        let odds =
            (0.55 + 0.1 * (civ.knowledge - 3.0).min(2.0) + ships - away / 600.0).clamp(0.15, 0.92);
        let name = civ.name.clone();
        let captain = self.add_person(person_kind::EXPLORER, id, "", 34);
        let who = self.full_name(captain);
        let place = self.region_name(shore).to_owned();
        if !self.dice.voyages.chance(odds) {
            self.person_mut(captain).note = "who sailed out and never came back".to_owned();
            self.end_person(captain);
            if self.voyages.lost_ships < 4 {
                let text = match self.dice.voyages.below(3) {
                    0 => format!("The ships of *{who}* left *{name}* and were never seen again."),
                    1 => format!("*{who}* sailed west for *{name}*. No ship returned."),
                    _ => format!("A fleet of *{name}* vanished beyond the horizon."),
                };
                self.log(event::EXPLORATION, &[id], home, false, text);
                self.set_last_why(0, "the open sea was wider than they knew");
            }
            self.voyages.lost_ships += 1;
            return;
        }
        self.person_mut(captain).region = shore;
        self.person_mut(captain).note = format!("who crossed the sea to {place}");
        let first = !self.voyages.crossed;
        if self.voyages.found.insert(land) || first {
            let text = match (first, self.dice.voyages.below(3)) {
                (true, _) => {
                    format!("*{who}* of *{name}* made the first crossing of the open ocean.")
                }
                (_, 0) => format!("*{who}* reached the shore of *{place}* for *{name}*."),
                (_, 1) => format!("Ships of *{name}* found new land at *{place}*."),
                _ => format!("*{who}* returned to *{name}* with word of *{place}*."),
            };
            let why = "its ships had learned the open sea";
            let event = self.log_why(event::EXPLORATION, &[id], shore, true, text, 0, why);
            if first {
                self.voyages.crossed = true;
                self.mark_epoch(event);
            }
            self.mark_key(id, event);
        }
        *self.voyages.known.entry(id).or_insert(0) |= bit(land);
        let pair = (home_land.min(land), home_land.max(land));
        if self.voyages.met.insert(pair) {
            self.meet(id, land, shore);
        }
    }

    // ---- Contact shock ----

    /// First meeting of two landmasses. If one side is far behind, sickness follows.
    fn meet(&mut self, id: u16, land: u16, shore: u16) {
        let mut best: f64 = 0.0;
        let mut victims: Vec<u16> = Vec::new();
        for region in 1..self.owner.len() {
            if self.land_of(region as u16) != land || self.owner[region] == id {
                continue;
            }
            best = best.max(self.knowledge[region]);
            let slot = self.settled[region];
            let holder = if self.owner[region] != 0 {
                self.owner[region]
            } else if slot != 0 {
                self.settlements[slot as usize].civ
            } else {
                0
            };
            if holder != 0 && holder != id && !victims.contains(&holder) {
                victims.push(holder);
            }
        }
        let gap = self.civ(id).knowledge - best;
        victims.retain(|&v| self.civ(v).knowledge + 0.45 < self.civ(id).knowledge);
        if gap <= 0.45 || victims.is_empty() {
            return;
        }
        let years = self.dice.voyages.between(5, 9);
        let loss = self.dice.voyages.range(0.20, 0.55);
        let rate = 1.0 - libm::pow(1.0 - loss, 1.0 / f64::from(years));
        let (name, other) = (self.civ(id).name.clone(), self.civ(victims[0]).name.clone());
        let text = match self.dice.voyages.below(3) {
            0 => format!("Sickness from the ships of *{name}* swept through the *{other}*."),
            1 => format!("The *{other}* met *{name}* and died of its fevers by the thousand."),
            _ => format!("Strange fevers followed *{name}* ashore. The *{other}* died in droves."),
        };
        let mut involved = vec![id];
        involved.extend(victims.iter().take(3));
        let why = "the newcomers carried sickness the people had never met";
        let event = self.log_why(event::DISASTER, &involved, shore, true, text, 0, why);
        for &v in &victims {
            self.mark_key(v, event);
            let until = self.year + 80;
            self.voyages.catching_up.insert(v, until);
        }
        self.voyages.plagues.push(Plague {
            land,
            until: self.year + years,
            rate,
            victims,
        });
    }

    fn spread_plagues(&mut self) {
        let year = self.year;
        let mut index = 0;
        while index < self.voyages.plagues.len() {
            let (land, rate) = (
                self.voyages.plagues[index].land,
                self.voyages.plagues[index].rate,
            );
            for region in 1..self.owner.len() {
                let colonist = self
                    .voyages
                    .colonies
                    .iter()
                    .any(|c| c.mother == self.owner[region]);
                if self.land_of(region as u16) == land && !colonist {
                    self.people[region] *= 1.0 - rate;
                }
            }
            if year >= self.voyages.plagues[index].until {
                self.voyages.plagues.remove(index);
            } else {
                index += 1;
            }
        }
        let alive = self.alive.clone();
        self.voyages
            .catching_up
            .retain(|id, until| alive.contains(id) && *until > year);
    }

    // ---- Colonies ----

    fn plant_colony(&mut self, id: u16) {
        let lucky = self.dice.voyages.chance(0.14);
        let civ = self.civ(id);
        let mine = self
            .voyages
            .colonies
            .iter()
            .filter(|c| c.mother == id)
            .count()
            + self.voyages.lost.iter().filter(|c| c.mother == id).count();
        if civ.age < age::SAIL || civ.stability < 0.35 || civ.regions < 10 || mine >= 4 {
            return;
        }
        if civ.overlord != 0 || !lucky {
            return;
        }
        let (home, culture, knowledge) = (civ.home, civ.culture, civ.knowledge);
        let home_land = self.land_of(home);
        let mask = self.voyages.known.get(&id).copied().unwrap_or(0);
        // Best site: free coast first, else the shore of a people far behind.
        let mut sites: Vec<(f64, u16)> = Vec::new();
        for region in 1..self.owner.len() as u16 {
            let land = self.land_of(region);
            let here = &self.world.regions[region as usize];
            let owner = self.owner[region as usize];
            if !here.coast || land == home_land || mask & bit(land) == 0 || owner == id {
                continue;
            }
            if self.settled[region as usize] != 0
                || self
                    .voyages
                    .colonies
                    .iter()
                    .any(|c| c.mother == id && c.land == land)
                || self
                    .voyages
                    .lost
                    .iter()
                    .any(|c| c.mother == id && c.land == land)
            {
                continue;
            }
            let mine_there = self
                .regions_of(id)
                .iter()
                .filter(|&&r| self.land_of(r) == land)
                .count();
            if mine_there >= 3 {
                continue;
            }
            let free = owner == 0;
            let weak = owner != 0
                && self.civ(owner).knowledge + 0.15 < knowledge
                && self.civ(owner).regions >= 6;
            if !free && !weak {
                continue;
            }
            let away = self.distance(home, region);
            let score = here.fertility + if free { 3.0 } else { 0.0 } - away / 150.0;
            sites.push((score, region));
        }
        sites.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
        let Some(&(_, region)) = sites.iter().take(6).find(|&&(_, r)| self.has_room(r)) else {
            return;
        };
        let land = self.land_of(region);
        let former = self.owner[region as usize];
        let place = self.namer.place(culture);
        self.give(region, id);
        let Some(_town) = self.found_settlement(id, region, size::VILLAGE, place.clone()) else {
            self.give(region, former);
            return;
        };
        self.people[region as usize] = self.people[region as usize].max(150.0);
        let name = self.civ(id).name.clone();
        let free_left = (1..self.owner.len())
            .filter(|&r| self.land_of(r as u16) == land && self.owner[r] == 0)
            .count();
        let big = self
            .world
            .regions
            .iter()
            .filter(|r| r.landmass == land)
            .count()
            > 60;
        let scramble = big && free_left < 15 && self.voyages.scrambled.insert(land);
        let text = if former != 0 {
            let other = self.civ(former).name.clone();
            self.shake_pact(id, former);
            match self.dice.voyages.below(3) {
                0 => format!("*{name}* bought the harbor of *{place}* from the *{other}*."),
                1 => format!("*{name}* seized *{place}* from the *{other}* and held it with guns."),
                _ => format!("*{name}* planted a trading post at *{place}*, on *{other}* land."),
            }
        } else if scramble {
            format!("*{name}* took *{place}* in the scramble for the last free land.")
        } else {
            match self.dice.voyages.below(3) {
                0 => format!("*{name}* founded a colony at *{place}* across the sea."),
                1 => format!("Settlers of *{name}* landed and built *{place}*."),
                _ => format!("The colony of *{place}* was founded by *{name}*."),
            }
        };
        let involved: Vec<u16> = [id, former].into_iter().filter(|&c| c != 0).collect();
        let event = self.log(
            event::FOUNDING,
            &involved,
            region,
            scramble || former != 0,
            text,
        );
        self.set_last_why(
            0,
            if scramble {
                "the last free land was going fast"
            } else {
                "new land across the sea"
            },
        );
        self.mark_key(id, event);
        let need = self.dice.voyages.between(6, 10) as u32;
        let year = self.year;
        self.voyages.colonies.push(Colony {
            mother: id,
            land,
            seat: region,
            founded: year,
            need,
        });
    }

    fn shake_pact(&mut self, a: u16, b: u16) {
        let key = crate::diplomacy::pair(a, b);
        if let Some(pact) = self.pacts.get_mut(&key) {
            pact.warmth = (pact.warmth - 0.4).max(-1.0);
        }
    }

    fn grow_colonies(&mut self) {
        let mut index = 0;
        while index < self.voyages.colonies.len() {
            let (mother, land, seat) = {
                let c = &self.voyages.colonies[index];
                (c.mother, c.land, c.seat)
            };
            let home_land = if self.is_alive(mother) {
                self.land_of(self.civ(mother).home)
            } else {
                0
            };
            let held = if self.is_alive(mother) {
                self.regions_of(mother)
                    .iter()
                    .filter(|&&r| self.land_of(r) == land)
                    .count()
            } else {
                0
            };
            if held == 0 || home_land == land || !self.is_alive(mother) {
                self.voyages.colonies.remove(index);
                continue;
            }
            index += 1;
            if self.civ(mother).stability < 0.3 || !self.dice.voyages.chance(0.4) {
                continue;
            }
            self.expand_colony(mother, land, seat);
        }
    }

    fn expand_colony(&mut self, mother: u16, land: u16, seat: u16) {
        let mine: Vec<u16> = self
            .regions_of(mother)
            .into_iter()
            .filter(|&r| self.land_of(r) == land)
            .collect();
        let mut best: Option<(f64, u16)> = None;
        let mut grabbed: Option<(f64, u16)> = None;
        for &r in &mine {
            for &n in &self.world.regions[r as usize].neighbors {
                let owner = self.owner[n as usize];
                if owner == mother {
                    continue;
                }
                let value =
                    self.world.regions[n as usize].fertility - self.distance(seat, n) / 90.0;
                if owner == 0 && self.settled[n as usize] == 0 {
                    if best.is_none_or(|(most, id)| value > most || (value == most && n < id)) {
                        best = Some((value, n));
                    }
                } else if owner != 0
                    && self.settled[n as usize] == 0
                    && self.civ(owner).knowledge + 0.15 < self.civ(mother).knowledge
                    && self.civ(owner).regions > 4
                    && grabbed.is_none_or(|(most, id)| value > most || (value == most && n < id))
                {
                    grabbed = Some((value, n));
                }
            }
        }
        let pick = best.or_else(|| grabbed.filter(|_| self.dice.voyages.chance(0.4)));
        let Some((_, region)) = pick else { return };
        self.people[region as usize] = self.people[region as usize].max(60.0);
        self.give(region, mother);
        if mine.len() % 4 == 1 && self.dice.voyages.chance(0.5) {
            self.found_colonial_town(mother, region);
        }
    }

    fn found_colonial_town(&mut self, mother: u16, region: u16) {
        if !self.has_room(region) || self.people[region as usize] < 40.0 {
            return;
        }
        let place = self.namer.place(self.civ(mother).culture);
        if self
            .found_settlement(mother, region, size::VILLAGE, place.clone())
            .is_some()
        {
            let name = self.civ(mother).name.clone();
            let text = match self.dice.voyages.below(3) {
                0 => format!("*{name}* founded the overseas town of *{place}*."),
                1 => format!("Colonists from *{name}* raised *{place}* inland."),
                _ => format!("The colony of *{name}* spread to *{place}*."),
            };
            self.log(event::FOUNDING, &[mother], region, false, text);
            self.set_last_why(0, "the colony had grown");
        }
    }

    fn place_at(&self, region: u16) -> String {
        let town = self.settled[region as usize];
        if town == 0 {
            self.region_name(region).to_owned()
        } else {
            self.settlements[town as usize].name.clone()
        }
    }

    fn colony_at_war(&self, mother: u16) -> bool {
        self.pacts
            .iter()
            .any(|(&(a, b), pact)| (a == mother || b == mother) && pact.war.is_some())
    }

    fn colony_struck(&self, mother: u16, seat: u16) -> bool {
        let home = self.civ(mother).home;
        self.drought[seat as usize] > 0
            || self.ruin[seat as usize] > 0.2
            || self.drought[home as usize] > 0
            || self.ruin[home as usize] > 0.2
            || self.trace_of(trace::HUNGER, u32::from(mother), 15) != 0
            || self.trace_of(trace::UPHEAVAL, u32::from(mother), 15) != 0
    }

    /// War or disaster severs a mature colony from its mother.
    fn lose_colonies(&mut self) {
        if self.voyages.lost.len() >= MAX_LOST {
            return;
        }
        let mut index = 0;
        while index < self.voyages.colonies.len() {
            let (mother, land, seat, founded, need) = {
                let c = &self.voyages.colonies[index];
                (c.mother, c.land, c.seat, c.founded, c.need)
            };
            if !self.is_alive(mother) || self.year - founded < COLONY_MATURES {
                index += 1;
                continue;
            }
            let home_land = self.land_of(self.civ(mother).home);
            let held = (1..self.owner.len())
                .any(|r| self.owner[r] == mother && self.land_of(r as u16) == land);
            if !held || home_land == land {
                index += 1;
                continue;
            }
            let war = self.colony_at_war(mother);
            let struck = !war && self.colony_struck(mother, seat);
            if (!war && !struck) || !self.dice.voyages.chance(0.06) {
                index += 1;
                continue;
            }
            let place = self.place_at(seat);
            let name = self.civ(mother).name.clone();
            let text = if war {
                match self.dice.voyages.below(3) {
                    0 => format!("War cut off the colony of *{place}* from *{name}*."),
                    1 => format!("*{name}* was cut off from its colony at *{place}* by war."),
                    _ => format!("The war left *{name}* cut off from its colony at *{place}*."),
                }
            } else {
                match self.dice.voyages.below(3) {
                    0 => format!("Disaster cut off the colony of *{place}* from *{name}*."),
                    1 => {
                        format!("*{name}* was cut off from its colony at *{place}* after disaster.")
                    }
                    _ => {
                        format!("The disaster left *{name}* cut off from its colony at *{place}*.")
                    }
                }
            };
            let event = self.log(event::POLITICS, &[mother], seat, false, text);
            self.set_last_why(
                0,
                if war {
                    "war closed the sea lanes"
                } else {
                    "a disaster closed the sea lanes"
                },
            );
            self.mark_key(mother, event);
            self.voyages.colonies.remove(index);
            let year = self.year;
            self.voyages.lost.push(LostColony {
                mother,
                land,
                seat,
                founded,
                need,
                since: year,
            });
            if self.voyages.lost.len() >= MAX_LOST {
                break;
            }
        }
    }

    /// Ships reach a lost colony again after two centuries out of contact.
    fn find_lost_colonies(&mut self) {
        let mut index = 0;
        while index < self.voyages.lost.len() {
            let (mother, land, seat, need, since) = {
                let c = &self.voyages.lost[index];
                (c.mother, c.land, c.seat, c.need, c.since)
            };
            let alive = self.is_alive(mother);
            let held = alive
                && (1..self.owner.len())
                    .any(|r| self.owner[r] == mother && self.land_of(r as u16) == land);
            let gone = !alive || !held || self.owner[seat as usize] != mother;
            if gone {
                self.voyages.lost.remove(index);
                continue;
            }
            if self.year - since < LOST_YEARS {
                index += 1;
                continue;
            }
            let years = self.year - since;
            let place = self.place_at(seat);
            let name = self.civ(mother).name.clone();
            let text = match self.dice.voyages.below(3) {
                0 => format!(
                    "*{name}* found its lost colony at *{place}* again after {years} years."
                ),
                1 => format!(
                    "Ships of *{name}* reached the lost colony of *{place}* after {years} years."
                ),
                _ => format!(
                    "After {years} years, *{name}* found *{place}*, its lost colony, again."
                ),
            };
            let event = self.log(event::EXPLORATION, &[mother], seat, true, text);
            self.set_last_why(0, "ships could cross again after the trouble");
            self.mark_key(mother, event);
            self.voyages.lost.remove(index);
            let year = self.year;
            self.voyages.colonies.push(Colony {
                mother,
                land,
                seat,
                founded: year,
                need,
            });
        }
    }

    // ---- Forgotten lands ----

    /// Old towns whose people died out and whose ground lies empty become forgotten
    /// lands, one story per dead people.
    fn forget_lands(&mut self) {
        if self.voyages.forgotten.len() >= MAX_FORGOTTEN {
            return;
        }
        for town in 1..self.settlements.len() {
            if self.voyages.forgotten.len() >= MAX_FORGOTTEN {
                break;
            }
            let ended = self.settlements[town].ended;
            let civ = self.settlements[town].civ;
            let seat = self.settlements[town].region;
            let big = self.settlements[town].size >= size::VILLAGE;
            let Some(ended) = ended else { continue };
            if !big
                || self.voyages.noted.contains(&civ)
                || self.is_alive(civ)
                || self.owner[seat as usize] != 0
                || self.settled[seat as usize] != 0
                || !self.empty_around(seat, 1)
            {
                continue;
            }
            let gone = self.civ(civ).ended.unwrap_or(ended).max(ended);
            let culture = self.civ(civ).culture;
            let faith = self.civ(civ).faith;
            let knowledge = self.civ(civ).knowledge;
            let land = self.land_of(seat);
            self.voyages.noted.insert(civ);
            self.voyages.forgotten.push(ForgottenLand {
                civ,
                town: u16::try_from(town).expect("ran out of settlement ids"),
                seat,
                land,
                culture,
                faith,
                knowledge,
                since: gone,
            });
        }
    }

    /// Whether no one owns or lives in any region this many steps from `seat`.
    fn empty_around(&self, seat: u16, steps: usize) -> bool {
        let mut near = vec![seat];
        let mut start = 0;
        for _ in 0..steps {
            let end = near.len();
            for index in start..end {
                for &n in &self.world.regions[near[index] as usize].neighbors {
                    if !near.contains(&n) {
                        near.push(n);
                    }
                }
            }
            start = end;
        }
        near.iter()
            .all(|&r| self.owner[r as usize] == 0 && self.settled[r as usize] == 0)
    }

    /// A realm that moves into a forgotten land, or reaches it from afar, finds it.
    fn find_forgotten_lands(&mut self) {
        let mut index = 0;
        while index < self.voyages.forgotten.len() {
            let (seat, since) = {
                let f = &self.voyages.forgotten[index];
                (f.seat, f.since)
            };
            let age = self.year - since;
            let town = self.settled[seat as usize];
            let taker = if self.owner[seat as usize] != 0 {
                Some(self.owner[seat as usize])
            } else if town != 0
                && self.civ(self.settlements[town as usize].civ).stage > stage::TRIBE
            {
                Some(self.settlements[town as usize].civ)
            } else {
                None
            };
            // Someone has come back to the land.
            if let Some(finder) = taker {
                let found = self.voyages.forgotten.remove(index);
                if age >= FORGOTTEN_YEARS && self.is_alive(finder) {
                    self.find_forgotten_land(finder, found);
                }
                continue;
            }
            if town != 0 {
                // A small people moved in quietly; the old land is lived in again.
                self.voyages.forgotten.remove(index);
                continue;
            }
            if age < FORGOTTEN_YEARS {
                index += 1;
                continue;
            }
            let Some(finder) = self.finder_for(seat) else {
                index += 1;
                continue;
            };
            if !self.dice.voyages.chance(FIND_CHANCE) {
                index += 1;
                continue;
            }
            let found = self.voyages.forgotten.remove(index);
            self.find_forgotten_land(finder, found);
        }
    }

    /// The realm best placed to reach a forgotten land: one whose land is near, else one
    /// whose ships have already found that coast. Lowest id wins a tie.
    fn finder_for(&self, seat: u16) -> Option<u16> {
        if let Some(id) = self.realm_near(seat) {
            return Some(id);
        }
        let land = self.land_of(seat);
        self.realms().into_iter().find(|&id| {
            let civ = self.civ(id);
            civ.stage > stage::TRIBE
                && civ.stability >= 0.3
                && self
                    .voyages
                    .known
                    .get(&id)
                    .is_some_and(|mask| mask & bit(land) != 0)
        })
    }

    /// The lowest-id realm holding land within a few steps of `seat`.
    fn realm_near(&self, seat: u16) -> Option<u16> {
        let mut near = vec![seat];
        let mut start = 0;
        let mut best: Option<u16> = None;
        for _ in 0..3 {
            let end = near.len();
            for index in start..end {
                let owner = self.owner[near[index] as usize];
                let realm = owner != 0
                    && self.is_alive(owner)
                    && self.civ(owner).stage > stage::TRIBE
                    && self.civ(owner).stability >= 0.3;
                if realm && best.is_none_or(|id| owner < id) {
                    best = Some(owner);
                }
                for &n in &self.world.regions[near[index] as usize].neighbors {
                    if !near.contains(&n) {
                        near.push(n);
                    }
                }
            }
            start = end;
        }
        best
    }

    fn find_forgotten_land(&mut self, finder: u16, found: ForgottenLand) {
        let years = self.year - found.since;
        if self.owner[found.seat as usize] == 0 {
            self.give(found.seat, finder);
        }
        let claimed = self.claim_old_land(finder, found.seat, found.land);
        // The old workshops teach something the finders had lost.
        let ahead = found.knowledge - self.civ(finder).knowledge;
        if ahead > 0.3 {
            self.civ_mut(finder).knowledge += (ahead * 0.12).min(0.3);
        }
        // A shrine still standing may pass its faith to a realm with none.
        let faith_kept = found.faith != 0
            && self.civ(finder).faith == 0
            && self
                .faith
                .faiths
                .get(found.faith as usize)
                .is_some_and(|faith| faith.ended_year.is_none());
        if faith_kept {
            self.civ_mut(finder).faith = found.faith;
        }
        let place = self.settlements[found.town as usize].name.clone();
        if claimed > 0 && self.has_room(found.seat) {
            let _ = self.found_settlement(finder, found.seat, size::VILLAGE, place.clone());
        }
        let name = self.civ(finder).name.clone();
        let people = self.civ(found.civ).name.clone();
        self.remember_lost_land(finder, found.civ, found.seat, place.clone(), years);
        let text = match self.dice.voyages.below(4) {
            0 => format!(
                "*{name}* found *{place}*, empty for {years} years, and claimed the forgotten land."
            ),
            1 => format!("After {years} years, *{name}* settled the forgotten land of *{place}*."),
            2 => format!(
                "*{name}* reached *{place}* after {years} years, and found only walls of the *{people}*."
            ),
            _ => format!(
                "After {years} years of forgetting, settlers of *{name}* raised *{place}* again."
            ),
        };
        let event = self.log(event::EXPLORATION, &[finder], found.seat, true, text);
        self.mark_key(finder, event);
    }

    /// Takes the old heart of a forgotten land and the free country around it.
    fn claim_old_land(&mut self, finder: u16, seat: u16, land: u16) -> usize {
        let mut claimed = 0;
        let mut near = vec![seat];
        let mut seen = vec![seat];
        let mut start = 0;
        for _ in 0..2 {
            let end = near.len();
            for index in start..end {
                let region = near[index];
                if self.land_of(region) != land {
                    continue;
                }
                let owner = self.owner[region as usize];
                let free = owner == 0 && self.settled[region as usize] == 0;
                if free {
                    self.people[region as usize] = self.people[region as usize].max(30.0);
                    self.give(region, finder);
                    claimed += 1;
                } else if owner != finder {
                    continue;
                }
                let next = self.world.regions[region as usize].neighbors.clone();
                for n in next {
                    if !seen.contains(&n) {
                        seen.push(n);
                        near.push(n);
                    }
                }
                if claimed >= CLAIMED_REGIONS {
                    return claimed;
                }
            }
            start = end;
        }
        claimed
    }

    /// A colony large and far enough becomes a realm of its own, under its mother.
    fn raise_colonies(&mut self) {
        let mut index = 0;
        while index < self.voyages.colonies.len() {
            let (mother, land, seat, founded, need) = {
                let c = &self.voyages.colonies[index];
                (c.mother, c.land, c.seat, c.founded, c.need)
            };
            let lucky = self.dice.voyages.chance(0.08);
            let civ = self.civ(mother);
            let ready = self.year - founded >= 20
                && civ.overlord == 0
                && self.realms().len() + 1 < self.most_civs()
                && self.distance(civ.home, seat) > 40.0
                && lucky;
            if !ready {
                index += 1;
                continue;
            }
            let land_regions: Vec<u16> = self
                .regions_of(mother)
                .into_iter()
                .filter(|&r| self.land_of(r) == land)
                .collect();
            let capital_region = self.settlements[civ.capital as usize].region;
            if (land_regions.len() as u32) < need || self.land_of(capital_region) == land {
                index += 1;
                continue;
            }
            if self.found_dominion(mother, &land_regions) {
                self.voyages.colonies.remove(index);
            } else {
                index += 1;
            }
        }
    }

    fn found_dominion(&mut self, mother: u16, land: &[u16]) -> bool {
        let Some(town) = land
            .iter()
            .filter_map(|&r| {
                let s = self.settled[r as usize];
                (s != 0).then_some((self.people[r as usize] as u32, s))
            })
            .max_by_key(|&(people, s)| (people, std::cmp::Reverse(s)))
            .map(|(_, s)| s)
        else {
            return false;
        };
        let seat = self.settlements[town as usize].region;
        let culture = self.civ(mother).culture;
        let name = self.namer.people(culture);
        let mut civ = Civ::new_tribe(name, culture, seat, self.year, &mut self.dice.voyages);
        let old = self.civ(mother);
        civ.knowledge = old.knowledge * 0.92;
        civ.stage = if land.len() >= 16 {
            stage::KINGDOM
        } else {
            stage::CHIEFDOM
        };
        civ.folk = old.folk;
        civ.faith = old.faith;
        civ.path = old.path;
        civ.wealth = old.wealth;
        civ.capital = town;
        civ.stability = 0.7;
        civ.overlord = mother;
        let home_land = self.land_of(old.home);
        civ.color = self.choose_color(seat);
        let child = self.add_civ(civ);
        self.skip_known_discoveries(child);
        for &region in land {
            self.give(region, child);
        }
        let mask = self.voyages.known.get(&mother).copied().unwrap_or(0);
        self.voyages.known.insert(child, mask);
        let year = self.year;
        self.voyages.subjects.push(Subject {
            child,
            mother,
            since: year,
            home_land,
        });
        let (old, new) = (self.civ(mother).name.clone(), self.civ(child).name.clone());
        let place = self.settlements[town as usize].name.clone();
        let text = match self.dice.voyages.below(3) {
            0 => format!("The colony around *{place}* became the realm of *{new}*, under *{old}*."),
            1 => format!("*{new}* was organized overseas, and its governor answered to *{old}*."),
            _ => format!("*{old}* gave its colonists at *{place}* a realm of their own: *{new}*."),
        };
        let event = self.log(event::FOUNDING, &[child, mother], seat, true, text);
        self.set_last_why(0, "the colony had grown large enough to govern");
        self.mark_key(child, event);
        true
    }

    // ---- Independence ----

    fn restless_subjects(&mut self) {
        let mut index = 0;
        while index < self.voyages.subjects.len() {
            let (child, mother, since) = {
                let s = &self.voyages.subjects[index];
                (s.child, s.mother, s.since)
            };
            let (c, m) = (self.civ(child), self.civ(mother));
            let bound = f64::from(self.year - since);
            let away = self.distance(c.home, m.home);
            let mut urge = 0.005 + 0.0001 * bound + 0.00005 * f64::from(c.regions) + 0.00005 * away;
            if m.stability < 0.5 {
                urge *= 2.0;
            }
            // Empires lose their colonies in waves from the age of steam on.
            urge *= match m.age {
                0..=3 => 0.4,
                4 => 3.0,
                _ => 6.0,
            };
            if bound >= 15.0 && self.dice.voyages.chance(urge.min(0.4)) {
                self.declare_independence(child, mother, false);
                self.voyages.subjects.remove(index);
            } else {
                index += 1;
            }
        }
    }

    /// Cuts the tie. `orphaned` means the mother is gone or failing.
    fn declare_independence(&mut self, child: u16, mother: u16, orphaned: bool) {
        if self.civ(child).overlord == mother {
            self.civ_mut(child).overlord = 0;
        }
        let (c, m) = (self.civ(child).name.clone(), self.civ(mother).name.clone());
        let home = self.civ(child).home;
        let angry = !orphaned && self.dice.voyages.chance(0.5);
        let key = crate::diplomacy::pair(child, mother);
        let year = self.year;
        if let Some(pact) = self.pacts.get_mut(&key) {
            if angry {
                pact.warmth = -0.9;
                pact.truce = year + 2;
            } else {
                pact.warmth = pact.warmth.max(0.1);
            }
        }
        if angry {
            self.set_status(key, status::RIVAL);
        }
        let text = if !self.is_alive(mother) {
            format!("With *{m}* gone, *{c}* was free at last.")
        } else if orphaned {
            format!("*{m}* was too weak to hold *{c}*, which went its own way.")
        } else if angry {
            match self.dice.voyages.below(3) {
                0 => format!("*{c}* declared independence from *{m}*, and war loomed."),
                1 => format!("The colonists of *{c}* threw off the rule of *{m}* by force."),
                _ => format!("*{c}* rose against *{m}* and tore up its charter."),
            }
        } else {
            match self.dice.voyages.below(3) {
                0 => format!("*{m}* let *{c}* go in peace."),
                1 => format!("*{c}* won its independence from *{m}* by treaty."),
                _ => format!("*{c}* left the rule of *{m}* with little bloodshed."),
            }
        };
        let involved: Vec<u16> = if self.is_alive(mother) {
            vec![child, mother]
        } else {
            vec![child]
        };
        let event = self.log(event::POLITICS, &involved, home, true, text);
        self.set_last_why(
            0,
            if !self.is_alive(mother) {
                "the mother realm was gone"
            } else if orphaned {
                "the mother realm was too weak to hold it"
            } else if angry {
                "taxes and rule from across the sea"
            } else {
                "a peaceful parting agreed by both"
            },
        );
        self.mark_key(child, event);
    }

    /// Subjects whose mother fell, failed or changed hands are free.
    pub fn free_orphans(&mut self) {
        let mut index = 0;
        while index < self.voyages.subjects.len() {
            let (child, mother) = {
                let s = &self.voyages.subjects[index];
                (s.child, s.mother)
            };
            let gone = !self.is_alive(child) || self.civ(child).overlord != mother;
            if gone {
                self.voyages.subjects.remove(index);
                continue;
            }
            let m = self.civ(mother);
            let core = self
                .regions_of(mother)
                .iter()
                .filter(|&&r| self.land_of(r) == self.land_of(m.home))
                .count();
            let failing = !self.is_alive(mother)
                || m.stability < 0.27
                || m.overlord != 0
                || core < 14
                || self.is_overlord(child);
            if failing {
                self.declare_independence(child, mother, true);
                self.voyages.subjects.remove(index);
            } else {
                index += 1;
            }
        }
        let alive = self.alive.clone();
        self.voyages.colonies.retain(|c| alive.contains(&c.mother));
        self.voyages.lost.retain(|c| alive.contains(&c.mother));
    }

    fn is_overlord(&self, civ: u16) -> bool {
        self.alive
            .iter()
            .any(|&other| self.civ(other).overlord == civ)
    }

    /// Mother and colony do not fight while bound.
    fn keep_the_peace(&mut self) {
        let pairs: Vec<(u16, u16)> = self
            .voyages
            .subjects
            .iter()
            .map(|s| crate::diplomacy::pair(s.child, s.mother))
            .collect();
        for key in pairs {
            if self.pacts.get(&key).is_some_and(|p| p.war.is_some()) {
                self.make_peace(key);
            }
            if let Some(pact) = self.pacts.get_mut(&key) {
                pact.warmth = pact.warmth.max(0.5);
            }
            if matches!(
                self.status_between(key.0, key.1),
                status::NEUTRAL | status::RIVAL
            ) {
                self.set_status(key, status::TRADE);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::sailed;

    #[test]
    fn ships_feel_the_current() {
        let east = (1.0, 0.0);
        assert!(sailed(100.0, east, (10.0, 0.0)) < 100.0);
        assert!(sailed(100.0, east, (-10.0, 0.0)) > 100.0);
        assert_eq!(sailed(100.0, east, (0.0, 10.0)), 100.0);
        let north = (0.0, 1.0);
        // North is up the map, so a step north is a negative dy.
        assert!(sailed(100.0, north, (0.0, -10.0)) < 100.0);
        assert!(sailed(100.0, north, (0.0, 10.0)) > 100.0);
    }
}
