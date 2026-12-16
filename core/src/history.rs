//! The simulation state and the yearly tick. Each system lives in its own module.

use std::collections::BTreeMap;

use crate::{
    contract::{self, Changes, HistoryEvent, START_YEAR, size, stage},
    diplomacy::Pact,
    hash::StateHasher,
    names::Namer,
    rng::{Rng, Stream},
    worldgen::World,
};

/// No new civ may form or split off once this many are alive. Tribes do not count.
pub const MOST_CIVS: usize = 16;
pub const CIV_COLORS: u8 = 12;
/// Settlements keep at least this many cells between them.
const SETTLEMENT_GAP: i32 = 22;

pub struct Civ {
    pub name: String,
    pub culture: u8,
    pub stage: u8,
    pub age: u8,
    pub color: u8,
    pub emblem: u8,
    /// Settlement id.
    pub capital: u16,
    /// Region id of the capital, or of a tribe's camp.
    pub home: u16,
    pub founded: i32,
    pub ended: Option<i32>,
    /// 0 to 3. Passing 1 and 2 opens the ancient and medieval ages.
    pub knowledge: f64,
    /// How many named discoveries this civ has made.
    pub learned: u8,
    /// Lasting drive, around 1.
    pub vigor: f64,
    /// Taste for war, 0 to 1.
    pub temper: f64,
    /// Slow swings of good and bad luck, around 0.
    pub fortune: f64,
    /// 0 to 1. Low values bring revolts and collapse.
    pub stability: f64,
    /// War exhaustion, from 0 up.
    pub weariness: f64,
    /// Saved-up effort towards claiming the next region.
    pub reach: f64,
    /// Year a tribe arrived at its current home.
    pub arrived: i32,
    // Totals, counted again every year.
    pub population: f64,
    pub regions: u32,
    /// Population once per decade, newest last.
    pub record: Vec<u32>,
    /// Importance and id of notable events, oldest first.
    pub notable: Vec<(u8, u32)>,
}

pub struct Settlement {
    pub name: String,
    pub civ: u16,
    pub region: u16,
    pub size: u8,
    pub founded: i32,
    pub ended: Option<i32>,
}

/// One independent random stream per system.
pub struct Dice {
    pub climate: Rng,
    pub tribes: Rng,
    pub realms: Rng,
    pub diplomacy: Rng,
    pub war: Rng,
    pub unrest: Rng,
    pub learning: Rng,
}

pub struct History {
    pub year: i32,
    pub world: World,
    pub namer: Namer,
    pub dice: Dice,

    // Per region. Slot 0 is "no region" and stays empty.
    pub owner: Vec<u16>,
    pub people: Vec<f64>,
    pub people_rounded: Vec<u32>,
    pub knowledge: Vec<f64>,
    /// Years of drought left.
    pub drought: Vec<u8>,
    /// Damage from war, 0 to 1.
    pub ruin: Vec<f64>,
    /// Living settlement in each region, or 0.
    pub settled: Vec<u16>,

    // Indexed by id. Slot 0 is a placeholder that ended before history began.
    pub civs: Vec<Civ>,
    pub settlements: Vec<Settlement>,
    /// Living civs and tribes, in id order.
    pub alive: Vec<u16>,
    /// Relations between pairs, lower id first.
    pub pacts: BTreeMap<(u16, u16), Pact>,
    /// How many civs know each named discovery.
    pub discoveries: Vec<u16>,
    pub event_count: u32,

    // Reporting only. Never read by the simulation and not part of the hash.
    events: Vec<HistoryEvent>,
    sent_civs: Vec<Option<contract::Civ>>,
    sent_settlements: Vec<Option<contract::Settlement>>,
}

impl History {
    pub fn new(seed: u32, world: World, namer: Namer) -> History {
        let slots = world.regions.len();
        let mut history = History {
            year: START_YEAR,
            world,
            namer,
            dice: Dice {
                climate: Rng::new(seed, Stream::Climate),
                tribes: Rng::new(seed, Stream::Tribes),
                realms: Rng::new(seed, Stream::Realms),
                diplomacy: Rng::new(seed, Stream::Diplomacy),
                war: Rng::new(seed, Stream::War),
                unrest: Rng::new(seed, Stream::Unrest),
                learning: Rng::new(seed, Stream::Learning),
            },
            owner: vec![0; slots],
            people: vec![0.0; slots],
            people_rounded: vec![0; slots],
            knowledge: vec![0.0; slots],
            drought: vec![0; slots],
            ruin: vec![0.0; slots],
            settled: vec![0; slots],
            civs: vec![Civ::placeholder()],
            settlements: vec![Settlement {
                name: String::new(),
                civ: 0,
                region: 0,
                size: 0,
                founded: START_YEAR,
                ended: Some(START_YEAR),
            }],
            alive: Vec::new(),
            pacts: BTreeMap::new(),
            discoveries: vec![0; crate::learning::DISCOVERIES.len()],
            event_count: 0,
            events: Vec::new(),
            sent_civs: Vec::new(),
            sent_settlements: Vec::new(),
        };
        history.first_people();
        history.count_totals();
        history
    }

    /// Advances exactly one year.
    pub fn tick(&mut self) {
        self.year += 1;
        self.change_climate();
        self.grow_population();
        self.live_as_tribes();
        self.grow_realms();
        self.spread_knowledge();
        self.deal_with_neighbors();
        self.fight_wars();
        self.face_unrest();
        self.count_totals();
    }

    fn count_totals(&mut self) {
        for &id in &self.alive {
            let civ = &mut self.civs[id as usize];
            civ.regions = 0;
            civ.population = 0.0;
        }
        for region in 1..self.owner.len() {
            self.people_rounded[region] = self.people[region] as u32;
            let owner = self.owner[region] as usize;
            if owner != 0 {
                self.civs[owner].regions += 1;
                self.civs[owner].population += self.people[region];
            }
        }
        let decade = (self.year - START_YEAR) % 10 == 0;
        for &id in &self.alive {
            let civ = &mut self.civs[id as usize];
            if civ.stage == stage::TRIBE {
                civ.population = self.people[civ.home as usize];
            }
            if decade {
                if civ.record.len() == 61 {
                    civ.record.remove(0);
                }
                civ.record.push(civ.population as u32);
            }
        }
    }

    // ---- Shared helpers ----

    pub fn civ(&self, id: u16) -> &Civ {
        &self.civs[id as usize]
    }

    pub fn civ_mut(&mut self, id: u16) -> &mut Civ {
        &mut self.civs[id as usize]
    }

    /// Living civs past the tribe stage, in id order.
    pub fn realms(&self) -> Vec<u16> {
        self.by_stage(|s| s > stage::TRIBE)
    }

    pub fn tribes(&self) -> Vec<u16> {
        self.by_stage(|s| s == stage::TRIBE)
    }

    fn by_stage(&self, wanted: impl Fn(u8) -> bool) -> Vec<u16> {
        self.alive
            .iter()
            .copied()
            .filter(|&id| wanted(self.civ(id).stage))
            .collect()
    }

    pub fn is_alive(&self, id: u16) -> bool {
        self.civ(id).ended.is_none()
    }

    pub fn add_civ(&mut self, civ: Civ) -> u16 {
        let id = u16::try_from(self.civs.len()).expect("ran out of civ ids");
        self.civs.push(civ);
        self.alive.push(id);
        id
    }

    /// Ends a civ for good. Its land and settlements must already be dealt with.
    pub fn end_civ(&mut self, id: u16) {
        let year = self.year;
        let civ = self.civ_mut(id);
        civ.ended = Some(year);
        civ.population = 0.0;
        civ.regions = 0;
        civ.capital = 0;
        self.alive.retain(|&other| other != id);
        self.pacts.retain(|&(a, b), _| a != id && b != id);
    }

    /// Founds a settlement, or returns None if another one is too close.
    pub fn found_settlement(
        &mut self,
        civ: u16,
        region: u16,
        size: u8,
        name: String,
    ) -> Option<u16> {
        if !self.has_room(region) {
            return None;
        }
        let id = u16::try_from(self.settlements.len()).expect("ran out of settlement ids");
        self.settlements.push(Settlement {
            name,
            civ,
            region,
            size,
            founded: self.year,
            ended: None,
        });
        self.settled[region as usize] = id;
        Some(id)
    }

    pub fn end_settlement(&mut self, id: u16) {
        let year = self.year;
        let settlement = &mut self.settlements[id as usize];
        settlement.ended = Some(year);
        self.settled[settlement.region as usize] = 0;
    }

    /// Whether a settlement could stand here without crowding another.
    pub fn has_room(&self, region: u16) -> bool {
        let here = &self.world.regions[region as usize];
        let (x, y) = (i32::from(here.x), i32::from(here.y));
        // Anything close enough to matter is within three steps over land.
        let mut near = vec![region];
        let mut start = 0;
        for _ in 0..3 {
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
        near.iter().all(|&other| {
            let spot = &self.world.regions[other as usize];
            let (dx, dy) = (i32::from(spot.x) - x, i32::from(spot.y) - y);
            self.settled[other as usize] == 0
                || dx * dx + dy * dy >= SETTLEMENT_GAP * SETTLEMENT_GAP
        })
    }

    /// Changes who owns a region, along with any settlement in it.
    pub fn give(&mut self, region: u16, civ: u16) {
        self.owner[region as usize] = civ;
        let settlement = self.settled[region as usize];
        if settlement != 0 {
            self.settlements[settlement as usize].civ = civ;
        }
    }

    pub fn regions_of(&self, civ: u16) -> Vec<u16> {
        (1..self.owner.len() as u16)
            .filter(|&region| self.owner[region as usize] == civ)
            .collect()
    }

    /// Living settlements of a civ, in id order.
    pub fn settlements_of(&self, civ: u16) -> Vec<u16> {
        (1..self.settlements.len() as u16)
            .filter(|&id| {
                let settlement = &self.settlements[id as usize];
                settlement.ended.is_none() && settlement.civ == civ
            })
            .collect()
    }

    pub fn distance(&self, a: u16, b: u16) -> f64 {
        let (a, b) = (
            &self.world.regions[a as usize],
            &self.world.regions[b as usize],
        );
        let (dx, dy) = (
            f64::from(a.x) - f64::from(b.x),
            f64::from(a.y) - f64::from(b.y),
        );
        (dx * dx + dy * dy).sqrt()
    }

    pub fn region_name(&self, region: u16) -> &str {
        &self.world.regions[region as usize].name
    }

    /// Writes an event. Wrap names in asterisks to show them in bold.
    pub fn log(&mut self, kind: u8, civs: &[u16], region: u16, major: bool, text: String) -> u32 {
        debug_assert!(text.chars().count() <= 120, "too long: {text}");
        debug_assert!(
            !text.contains("**") && !text.contains("  "),
            "missing name: {text}"
        );
        self.event_count += 1;
        let id = self.event_count;
        for &civ in civs {
            let notable = &mut self.civs[civ as usize].notable;
            notable.push((u8::from(major), id));
            if notable.len() > 40 {
                let least = notable.iter().map(|n| n.0).min().unwrap_or(0);
                let first = notable.iter().position(|n| n.0 == least).unwrap_or(0);
                notable.remove(first);
            }
        }
        self.events.push(HistoryEvent {
            id,
            year: self.year,
            kind,
            civs: civs.iter().copied().take(4).collect(),
            region,
            major,
            text,
        });
        id
    }

    /// Makes sure an event shows up in a civ's short history.
    pub fn mark_key(&mut self, civ: u16, event: u32) {
        if let Some(entry) = self.civs[civ as usize]
            .notable
            .iter_mut()
            .find(|n| n.1 == event)
        {
            entry.0 = 2;
        }
    }

    // ---- Reporting ----

    pub fn take_changes(&mut self) -> Changes {
        self.sent_civs.resize(self.civs.len(), None);
        self.sent_settlements.resize(self.settlements.len(), None);
        let mut civs = Vec::new();
        for id in 1..self.civs.len() {
            let sent = &self.sent_civs[id];
            if sent.as_ref().is_some_and(|old| old.ended_year.is_some()) {
                continue;
            }
            let civ = &self.civs[id];
            let now = contract::Civ {
                id: id as u16,
                name: civ.name.clone(),
                stage: civ.stage,
                age: civ.age,
                color: civ.color,
                emblem: civ.emblem,
                capital: civ.capital,
                population: steady(sent.as_ref().map(|old| old.population), civ.population),
                founded_year: civ.founded,
                ended_year: civ.ended,
            };
            if sent.as_ref() != Some(&now) {
                civs.push(now.clone());
                self.sent_civs[id] = Some(now);
            }
        }
        let mut settlements = Vec::new();
        for id in 1..self.settlements.len() {
            let sent = &self.sent_settlements[id];
            if sent.as_ref().is_some_and(|old| old.ended_year.is_some()) {
                continue;
            }
            let settlement = &self.settlements[id];
            let spot = &self.world.regions[settlement.region as usize];
            let townsfolk = if settlement.ended.is_some() {
                0.0
            } else {
                self.people[settlement.region as usize] * townsfolk_share(settlement.size)
            };
            let now = contract::Settlement {
                id: id as u16,
                name: settlement.name.clone(),
                civ: settlement.civ,
                region: settlement.region,
                x: spot.x,
                y: spot.y,
                size: settlement.size,
                population: steady(sent.as_ref().map(|old| old.population), townsfolk),
                founded_year: settlement.founded,
                ended_year: settlement.ended,
            };
            if sent.as_ref() != Some(&now) {
                settlements.push(now.clone());
                self.sent_settlements[id] = Some(now);
            }
        }
        Changes {
            year: self.year,
            civs,
            settlements,
            events: std::mem::take(&mut self.events),
        }
    }

    pub fn detail(&self, id: u16) -> Option<contract::CivDetail> {
        let civ = self.civs.get(id as usize).filter(|_| id != 0)?;
        let record = &civ.record;
        let growth = match record.as_slice() {
            [.., before, now] if *before > 0 => f64::from(*now) / f64::from(*before) - 1.0,
            _ => 0.0,
        };
        let lately = match record.len() {
            0..=1 => 0.0,
            n => {
                let before = f64::from(record[n.saturating_sub(5)].max(1));
                f64::from(record[n - 1]) / before - 1.0
            }
        };
        let settlements = self.settlements_of(id);
        let walled = settlements
            .iter()
            .filter(|&&s| self.settlements[s as usize].size >= size::WALLED_TOWN)
            .count();
        // The most important events, newest first within the same importance.
        let mut key = civ.notable.clone();
        key.sort_by_key(|&(weight, event)| std::cmp::Reverse((weight, event)));
        if let Some(&first) = civ.notable.iter().find(|n| n.0 == 2) {
            key.retain(|&entry| entry != first);
            key.insert(0, first);
        }
        key.truncate(6);
        let mut key: Vec<u32> = key.into_iter().map(|(_, event)| event).collect();
        key.sort_unstable();
        Some(contract::CivDetail {
            id,
            trend: if civ.ended.is_some() || lately < -0.04 {
                "falling"
            } else if lately > 0.04 {
                "rising"
            } else {
                "steady"
            },
            growth_per_decade: (growth * 1000.0).round() / 1000.0,
            population_history: record.clone(),
            settlement_count: settlements.len() as u32,
            walled_count: walled as u32,
            key_events: key,
            relations: self.relations_of(id),
        })
    }

    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.i32(self.year);
        hasher.u128(self.namer.position());
        let dice = &self.dice;
        for rng in [
            &dice.climate,
            &dice.tribes,
            &dice.realms,
            &dice.diplomacy,
            &dice.war,
            &dice.unrest,
            &dice.learning,
        ] {
            hasher.u128(rng.position());
        }
        hasher.bytes(&self.world.biome);
        hasher.bytes(&self.world.elevation);
        hasher.bytes(&self.world.flags);
        for &region in &self.world.cell_region {
            hasher.u16(region);
        }
        for region in 0..self.owner.len() {
            hasher.u16(self.owner[region]);
            hasher.f64(self.people[region]);
            hasher.f64(self.knowledge[region]);
            hasher.bytes(&[self.drought[region]]);
            hasher.f64(self.ruin[region]);
            hasher.u16(self.settled[region]);
        }
        for civ in &self.civs {
            hasher.str(&civ.name);
            hasher.bytes(&[
                civ.culture,
                civ.stage,
                civ.age,
                civ.color,
                civ.emblem,
                civ.learned,
            ]);
            hasher.u16(civ.capital);
            hasher.u16(civ.home);
            hasher.i32(civ.founded);
            hasher.i32(civ.ended.unwrap_or(i32::MAX));
            hasher.i32(civ.arrived);
            for value in [
                civ.knowledge,
                civ.vigor,
                civ.temper,
                civ.fortune,
                civ.stability,
                civ.weariness,
                civ.reach,
                civ.population,
            ] {
                hasher.f64(value);
            }
            hasher.u32(civ.regions);
            for &count in &civ.record {
                hasher.u32(count);
            }
            for &(weight, event) in &civ.notable {
                hasher.bytes(&[weight]);
                hasher.u32(event);
            }
        }
        for settlement in &self.settlements {
            hasher.str(&settlement.name);
            hasher.u16(settlement.civ);
            hasher.u16(settlement.region);
            hasher.bytes(&[settlement.size]);
            hasher.i32(settlement.founded);
            hasher.i32(settlement.ended.unwrap_or(i32::MAX));
        }
        for (&(a, b), pact) in &self.pacts {
            hasher.u16(a);
            hasher.u16(b);
            pact.hash(hasher);
        }
        for &count in &self.discoveries {
            hasher.u16(count);
        }
        hasher.u32(self.event_count);
    }
}

impl Civ {
    fn placeholder() -> Civ {
        Civ {
            name: String::new(),
            culture: 0,
            stage: stage::TRIBE,
            age: 0,
            color: 0,
            emblem: 0,
            capital: 0,
            home: 0,
            founded: START_YEAR,
            ended: Some(START_YEAR),
            knowledge: 0.0,
            learned: 0,
            vigor: 1.0,
            temper: 0.5,
            fortune: 0.0,
            stability: 0.7,
            weariness: 0.0,
            reach: 0.0,
            arrived: START_YEAR,
            population: 0.0,
            regions: 0,
            record: Vec::new(),
            notable: Vec::new(),
        }
    }

    pub fn new_tribe(name: String, culture: u8, home: u16, year: i32, rng: &mut Rng) -> Civ {
        Civ {
            name,
            culture,
            home,
            founded: year,
            ended: None,
            emblem: rng.below(4) as u8,
            vigor: rng.range(0.7, 1.2) + if rng.chance(0.14) { 0.45 } else { 0.0 },
            temper: rng.range(0.1, 0.95),
            arrived: year,
            ..Civ::placeholder()
        }
    }
}

/// Share of a region's people who live in its settlement.
fn townsfolk_share(size: u8) -> f64 {
    match size {
        size::CAMP => 0.9,
        size::VILLAGE => 0.3,
        size::TOWN => 0.35,
        _ => 0.45,
    }
}

/// Keeps the last reported number until the real one moves more than 1%.
fn steady(sent: Option<u32>, now: f64) -> u32 {
    let now = now as u32;
    match sent {
        Some(old) if old.abs_diff(now) <= old / 100 => old,
        _ => now,
    }
}
