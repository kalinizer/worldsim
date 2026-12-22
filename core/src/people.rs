//! Population in every region, and the tribes that wander, settle, split and fade.

use crate::{
    contract::{age, event, size, stage},
    history::{Civ, History},
    worldgen::Region,
};

const MOST_TRIBES: usize = 46;

/// Last words remembered for people who were known for something.
const LAST_WORDS: [&str; 12] = [
    "I have seen enough of the world.",
    "Keep the fire burning after me.",
    "Tell them I did what I could.",
    "One more spring, then rest.",
    "I leave with few regrets.",
    "Do not weep for me.",
    "I was glad of the road I walked.",
    "Remember me as I was.",
    "The rest is for those after me.",
    "I wish I had planted more trees.",
    "Let the fields be sown in spring.",
    "I am not afraid of the dark.",
];

/// How much more food a people's knowledge lets the same land give.
pub fn food_factor(knowledge: f64) -> f64 {
    if knowledge < 1.0 {
        0.30 + 1.70 * knowledge * knowledge
    } else if knowledge < 2.0 {
        2.0 + 6.0 * (knowledge - 1.0)
    } else if knowledge < 4.0 {
        8.0 + 9.0 * (knowledge - 2.0)
    } else if knowledge < 6.0 {
        // Machines, fertilizer and medicine.
        26.0 + 37.0 * (knowledge - 4.0)
    } else {
        100.0 + 15.0 * (knowledge - 6.0)
    }
}

impl History {
    /// People a region can feed this year.
    pub fn capacity(&self, region: u16) -> f64 {
        let slot = region as usize;
        let land: &Region = &self.world.regions[slot];
        let mut food = f64::from(land.area) * land.fertility * food_factor(self.knowledge[slot]);
        let settlement = self.settled[slot];
        if settlement != 0 {
            let town = &self.settlements[settlement as usize];
            food *= match town.size {
                size::CAMP => 1.0,
                size::VILLAGE => 1.2,
                size::TOWN => 1.7,
                size::WALLED_TOWN => 2.3,
                _ => 2.8,
            };
            let civ = self.civ(town.civ);
            if civ.capital == settlement && civ.stage > stage::TRIBE {
                food *= 1.6;
            }
            // 0360: a market town where three routes or more meet brings in food from afar.
            if self
                .route_hubs
                .get(settlement as usize)
                .is_some_and(|&n| n >= 3)
            {
                food *= 1.15;
            }
        }
        if self.drought[slot] > 0 {
            food *= 0.6;
        }
        (food * self.food[slot] * (1.0 - 0.6 * self.ruin[slot])).max(1.0)
    }

    pub fn first_people(&mut self) {
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            self.people[slot] = self.capacity(region) * 0.08;
        }
        // The first tribes start on good land, spread well apart. 1087: fewer tribes spread
        // further apart, more crowd closer.
        let mut homes: Vec<u16> = Vec::new();
        let count = self.owner.len() as u32 - 1;
        let wanted = usize::from(self.tuning.tribes);
        let apart = if self.tuning.tribes == crate::history::FIRST_TRIBES {
            42.0
        } else {
            42.0 * libm::sqrt(f64::from(crate::history::FIRST_TRIBES) / wanted as f64)
        };
        for _ in 0..1_200 {
            let region = 1 + self.dice.tribes.below(count) as u16;
            let good = self.world.regions[region as usize].fertility > 6.0;
            if good && homes.iter().all(|&h| self.distance(h, region) > apart) {
                homes.push(region);
            }
            if homes.len() == wanted {
                break;
            }
        }
        for home in homes {
            self.add_tribe(home);
        }
    }

    /// Adds a tribe with a camp. The region must have room for one.
    pub(crate) fn add_tribe(&mut self, home: u16) -> Option<u16> {
        if !self.has_room(home) {
            return None;
        }
        let culture = self.world.regions[home as usize].culture;
        let name = self.namer.people(culture);
        let mut tribe = Civ::new_tribe(
            name.clone(),
            culture,
            home,
            self.year,
            &mut self.dice.tribes,
        );
        tribe.knowledge = self.knowledge[home as usize];
        let id = self.add_civ(tribe);
        let camp = self
            .found_settlement(id, home, size::CAMP, format!("{name} camp"))
            .expect("room was checked above");
        self.civ_mut(id).capital = camp;
        let slot = home as usize;
        self.people[slot] = self.people[slot].max(self.dice.tribes.range(150.0, 420.0));
        Some(id)
    }

    /// 0172: after a long war or a drought ends, a realm's people have more children for a
    /// generation's start.
    pub fn start_boom(&mut self, civ: u16, years: i32) {
        if civ == 0 || !self.is_alive(civ) {
            return;
        }
        let until = self.year + years;
        let entry = self.booms.entry(civ).or_insert(until);
        *entry = (*entry).max(until);
    }

    /// Births run this much faster in the realm's lands this year.
    pub fn boom_of(&self, civ: u16) -> f64 {
        match self.booms.get(&civ) {
            Some(&until) if until > self.year => 1.4,
            _ => 1.0,
        }
    }

    pub fn grow_population(&mut self) {
        let year = self.year;
        self.booms.retain(|_, until| *until > year);
        // Capacity does not depend on people, so work it out once per region and
        // let the migration pass below reuse it.
        let mut limits = vec![0.0; self.owner.len()];
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            self.ruin[slot] = (self.ruin[slot] - 0.02).max(0.0);
            let limit = self.capacity(region);
            limits[slot] = limit;
            let people = self.people[slot];
            let rate = 0.013 * self.boom_of(self.owner[slot]);
            self.people[slot] = if people < limit {
                people + rate * people * (1.0 - people / limit) + 0.02
            } else {
                people + 0.07 * (limit - people)
            };
        }
        // Crowded regions send people to the emptiest neighbor. A quarter of them each year.
        let turn = self.year.rem_euclid(4) as usize;
        for region in (1..self.owner.len()).skip(turn).step_by(4) {
            let fullness = self.people[region] / limits[region];
            if fullness < 0.35 {
                continue;
            }
            let mut best: Option<(f64, u16)> = None;
            for &n in &self.world.regions[region].neighbors {
                let limit = limits[n as usize];
                let there = self.people[n as usize] / limit;
                if limit > 40.0 && there < fullness && best.is_none_or(|(least, _)| there < least) {
                    best = Some((there, n));
                }
            }
            if let Some((there, n)) = best {
                let moving = self.people[region] * 0.05 * (fullness - there).min(1.0);
                self.people[region] -= moving;
                self.people[n as usize] += moving;
            }
        }
        self.drain_cities();
        // Wars of last year may have left an empire with captives to move.
        self.deport_captives();
        self.speak_last_words();
    }

    /// 0167: before sanitation a big town buries more people than are born in it, and the
    /// countryside of the same realm sends its young to fill the gap. Ends with the industrial age.
    pub(crate) fn drain_cities(&mut self) {
        let mut cities: Vec<u16> = self
            .settlements
            .iter()
            .filter(|s| {
                s.ended.is_none()
                    && s.size >= size::WALLED_TOWN
                    && s.civ != 0
                    && self.owner[s.region as usize] == s.civ
                    && self.civ(s.civ).age < age::INDUSTRIAL
                    && self.people[s.region as usize] >= 12_000.0
            })
            .map(|s| s.region)
            .collect();
        cities.sort_unstable();
        cities.dedup();
        for city in cities {
            let slot = city as usize;
            let lost = self.people[slot] * 0.012;
            self.people[slot] -= lost;
            let owner = self.owner[slot];
            let mut wanted = lost * 1.1;
            for &n in &self.world.regions[slot].neighbors.clone() {
                if wanted <= 0.0 || self.owner[n as usize] != owner {
                    continue;
                }
                let moving = (self.people[n as usize] * 0.006).min(wanted);
                self.people[n as usize] -= moving;
                self.people[slot] += moving;
                wanted -= moving;
            }
        }
    }

    /// Records the last words of notable people who died the year before.
    /// The people step runs before deaths later in a year, so this keeps a one-year lag
    /// without reading the year of each person.
    fn speak_last_words(&mut self) {
        let Some(died) = self.year.checked_sub(1) else {
            return;
        };
        // `living` keeps only the ids still alive, in id order, so the ids that left
        // it since the last reading are the dead of the year before. Merging two
        // sorted lists costs the living, not everyone ever recorded.
        let mut gone = Vec::new();
        let mut next = 0;
        for &id in &self.living_seen {
            while self.living.get(next).is_some_and(|&now| now < id) {
                next += 1;
            }
            if self.living.get(next) == Some(&id) {
                next += 1;
            } else {
                gone.push(id);
            }
        }
        // Anyone recorded since the last reading was never in `living_seen`, so
        // look at just the new tail of `persons` for people who already ended.
        let first_new = self.persons_seen;
        self.persons_seen = self.persons.len();
        for id in first_new as u32..self.persons_seen as u32 {
            if self.person(id).died_year.is_some() {
                gone.push(id);
            }
        }
        let mut dead = Vec::new();
        let mut later = Vec::new();
        for id in gone {
            if self.person(id).died_year != Some(died) {
                // Ended this year rather than last: read them next year instead.
                later.push(id);
                continue;
            }
            let person = self.person(id);
            if !person.note.is_empty() && died - person.born_year >= 18 {
                dead.push(id);
            }
        }
        self.living_seen.clear();
        self.living_seen.extend_from_slice(&self.living);
        for id in later {
            let at = self.living_seen.partition_point(|&other| other < id);
            self.living_seen.insert(at, id);
        }
        for id in dead {
            if !self.dice.tribes.chance(0.05) {
                continue;
            }
            let person = self.person(id);
            let (civ, region) = (person.civ, person.region);
            if civ == 0 || usize::from(civ) >= self.civs.len() || !self.is_alive(civ) {
                continue;
            }
            let name = self.full_name(id);
            let civ_name = self.civ(civ).name.clone();
            let quote = *self.dice.tribes.pick(&LAST_WORDS);
            let text = match self.dice.tribes.below(3) {
                0 => format!("The last words of *{name}* of *{civ_name}*: {quote}"),
                1 => format!("*{name}* of *{civ_name}* left these last words: {quote}"),
                _ => format!("*{name}* of *{civ_name}* said as last words: {quote}"),
            };
            let text = if text.chars().count() <= 120 {
                text
            } else {
                format!("The last words of *{name}*: {quote}")
            };
            if text.chars().count() > 120 {
                continue;
            }
            let here = if region == 0 {
                self.civ(civ).home
            } else {
                region
            };
            self.log(event::CULTURE, &[civ], here, false, text);
            self.set_last_why(0, "words kept by those who were there");
        }
    }

    pub fn live_as_tribes(&mut self) {
        for id in self.tribes() {
            let home = self.civ(id).home;
            let here = self.people[home as usize];
            if here < 45.0 {
                self.fade_away(id);
                continue;
            }
            let camp = self.civ(id).capital;
            let wandering = self.settlements[camp as usize].size == size::CAMP;
            if wandering {
                let stayed = self.year - self.civ(id).arrived;
                let fertile = self.world.regions[home as usize].fertility;
                if stayed > 25
                    && fertile > 5.0
                    && !self.is_herder(id)
                    && self.dice.tribes.chance(0.02)
                {
                    self.settle_down(id);
                } else if self.dice.tribes.chance(0.09) {
                    self.wander(id);
                }
            }
            if here > 260.0 && self.tribes().len() < MOST_TRIBES && self.dice.tribes.chance(0.0016)
            {
                self.split_tribe(id);
            }
        }
    }

    fn wander(&mut self, id: u16) {
        let home = self.civ(id).home;
        let camp = self.civ(id).capital;
        let mut best: Option<(f64, u16)> = None;
        for &n in &self.world.regions[home as usize].neighbors.clone() {
            if self.owner[n as usize] != 0 || self.settled[n as usize] != 0 {
                continue;
            }
            let score = self.capacity(n) * self.dice.tribes.range(0.5, 1.5);
            if best.is_none_or(|(most, _)| score > most) {
                best = Some((score, n));
            }
        }
        let Some((score, next)) = best else { return };
        if score < 0.5 * self.capacity(home) {
            return;
        }
        // Lift the camp first, so it does not block its own new place.
        self.settled[home as usize] = 0;
        if !self.has_room(next) {
            self.settled[home as usize] = camp;
            return;
        }
        self.settled[next as usize] = camp;
        self.settlements[camp as usize].region = next;
        let moving = self.people[home as usize] * 0.85;
        self.people[home as usize] -= moving;
        self.people[next as usize] += moving;
        let year = self.year;
        let civ = self.civ_mut(id);
        civ.home = next;
        civ.arrived = year;
    }

    fn settle_down(&mut self, id: u16) {
        let (home, camp) = (self.civ(id).home, self.civ(id).capital);
        let place = self.region_name(home).to_owned();
        let region = &self.world.regions[home as usize];
        let setting = match (region.river, region.coast) {
            (true, true) => "river delta",
            (true, false) => "river valley",
            (false, true) => "shore",
            (false, false) => "plain",
        };
        let name = self.civ(id).name.clone();
        let village = &mut self.settlements[camp as usize];
        village.size = size::VILLAGE;
        village.name = place.clone();
        self.knowledge[home as usize] = self.knowledge[home as usize].max(0.12);
        let text = match self.dice.tribes.below(3) {
            0 => format!("*{name}* clans settled the {place} {setting}."),
            1 => format!("The *{name}* gave up wandering and built huts at *{place}*."),
            _ => format!("The first fields were sown at *{place}* by the *{name}*."),
        };
        let event = self.log(event::FOUNDING, &[id], home, false, text);
        let stayed = self.year - self.civ(id).arrived;
        self.set_last_why(0, &format!("settled after {stayed} years on good land"));
        self.mark_key(id, event);
    }

    fn split_tribe(&mut self, id: u16) {
        let home = self.civ(id).home;
        let mut options: Vec<u16> = Vec::new();
        for region in 1..self.owner.len() as u16 {
            let slot = region as usize;
            let distance = self.distance(home, region);
            if self.owner[slot] == 0
                && (24.0..75.0).contains(&distance)
                && self.world.regions[slot].landmass == self.world.regions[home as usize].landmass
                && self.world.regions[slot].fertility > 4.0
                && self.has_room(region)
            {
                options.push(region);
            }
        }
        if options.is_empty() {
            return;
        }
        let target = *self.dice.tribes.pick(&options);
        let Some(child) = self.add_tribe(target) else {
            return;
        };
        self.people[home as usize] *= 0.75;
        let knowledge = self.civ(id).knowledge * 0.95;
        self.civ_mut(child).knowledge = knowledge;
        let (parent, name) = (self.civ(id).name.clone(), self.civ(child).name.clone());
        let place = self.region_name(target).to_owned();
        let text = match self.dice.tribes.below(3) {
            0 => format!("The *{name}* parted from the *{parent}* and set out for {place}."),
            1 => format!("A quarrel split the *{parent}*. The *{name}* left for {place}."),
            _ => format!("*{name}* hunters left the *{parent}* to follow the herds to {place}."),
        };
        let event = self.log(event::FOUNDING, &[child, id], target, false, text);
        self.set_last_why(0, "too many people for one camp");
        self.mark_key(child, event);
    }

    fn fade_away(&mut self, id: u16) {
        let (home, camp) = (self.civ(id).home, self.civ(id).capital);
        let name = self.civ(id).name.clone();
        let text = if self.drought[home as usize] > 0 {
            format!("The *{name}* scattered after a long drought.")
        } else {
            match self.dice.tribes.below(2) {
                0 => format!(
                    "The last of the *{name}* drifted away from {}.",
                    self.region_name(home)
                ),
                _ => format!("The *{name}* dwindled and were forgotten."),
            }
        };
        let dry = self.drought[home as usize] > 0;
        self.log(event::COLLAPSE, &[id], home, false, text);
        self.set_last_why(
            0,
            if dry {
                "a long drought"
            } else {
                "too few people were left"
            },
        );
        self.end_settlement(camp);
        self.end_civ(id);
    }
}

#[cfg(test)]
mod boom_tests {
    use crate::{
        history::History,
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    #[test]
    fn booms_follow_wars_and_quicken_births() {
        let mut namer = Namer::new(Rng::new(42, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(42, Stream::Terrain), &mut namer);
        let mut h = History::new(42, world, namer);
        let mut seen = 0;
        for _ in 0..2_000 {
            h.tick();
            seen += h.booms.len();
        }
        assert!(seen > 0, "no realm had a baby boom in 2,000 years");
        let civ = h.alive[0];
        h.booms.insert(civ, h.year + 5);
        assert!((h.boom_of(civ) - 1.4).abs() < 1e-12);
        h.booms.insert(civ, h.year);
        assert!((h.boom_of(civ) - 1.0).abs() < 1e-12);
    }
}

#[cfg(test)]
mod sink_tests {
    use crate::{
        contract::size,
        history::History,
        names::Namer,
        rng::{Rng, Stream},
        worldgen::World,
    };

    #[test]
    fn old_cities_are_filled_from_the_countryside() {
        let mut namer = Namer::new(Rng::new(42, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(42, Stream::Terrain), &mut namer);
        let mut h = History::new(42, world, namer);
        let mut found = None;
        for _ in 0..3_000 {
            h.tick();
            found = h
                .settlements
                .iter()
                .find(|s| {
                    s.ended.is_none()
                        && s.size >= size::WALLED_TOWN
                        && h.owner[s.region as usize] == s.civ
                        && h.civ(s.civ).age < crate::contract::age::INDUSTRIAL
                        && h.people[s.region as usize] >= 12_000.0
                })
                .map(|s| s.region);
            if found.is_some() {
                break;
            }
        }
        let city = found.expect("no big walled town before the industrial age in 3,000 years");
        let before: f64 = h.people.iter().sum();
        let near: f64 = h.world.regions[city as usize]
            .neighbors
            .iter()
            .filter(|&&n| h.owner[n as usize] == h.owner[city as usize])
            .map(|&n| h.people[n as usize])
            .sum();
        h.drain_cities();
        let after: f64 = h.people.iter().sum();
        let near_after: f64 = h.world.regions[city as usize]
            .neighbors
            .iter()
            .filter(|&&n| h.owner[n as usize] == h.owner[city as usize])
            .map(|&n| h.people[n as usize])
            .sum();
        assert!(
            after < before,
            "cities should cost lives: {before} -> {after}"
        );
        assert!(
            near_after < near,
            "the countryside should send people: {near} -> {near_after}"
        );
    }
}
