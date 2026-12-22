//! The information age and the space age.
//!
//! From knowledge 5.4 the first realms build launch pads and put satellites up. Two
//! leading rivals then push each other through six steps: a person in orbit, the Moon,
//! a station, a Moon base, a Mars colony and ships for another sun. A step is a project
//! with a duration, setbacks, sometimes accidents, and often a partner. The Moon base
//! and the Mars colony keep a population of their own. Beside the race, ideas cross the
//! connected realms within a few years, and a few firsts of the information age happen.

use std::collections::BTreeMap;

use crate::{
    contract::{age, event, person_kind, site_kind, status},
    effects::Effect,
    hash::StateHasher,
    history::History,
};

const MOST_PADS: usize = 8;
const MOST_SATELLITES: u32 = 25;
const MOST_SHIPS: u8 = 3;
/// Knowledge the leader needs for each step of the race.
const NEEDS: [f64; 6] = [5.6, 6.0, 6.2, 6.6, 7.3, 7.6];
/// Years a step takes for an average leader.
const YEARS: [f64; 6] = [6.0, 9.0, 8.0, 12.0, 18.0, 22.0];
const ORBIT: u8 = 0;
const MOON: u8 = 1;
const STATION: u8 = 2;
const MOON_BASE: u8 = 3;
const MARS: u8 = 4;
const SHIP: u8 = 5;

const SERIES: [&str; 12] = [
    "Lantern", "Beacon", "Meridian", "Kestrel", "Halcyon", "Compass", "Tern", "Sparrow", "Orrery",
    "Vesper", "Mariner", "Loom",
];
const STATIONS: [&str; 6] = [
    "Concord",
    "Long House",
    "Meeting Ring",
    "Ringed Gate",
    "Hearth",
    "Anchorage",
];
const MOON_BASES: [&str; 5] = [
    "Quiet Camp",
    "Tranquil Dome",
    "Silver Landing",
    "Pale Harbor",
    "Crater Home",
];
const MARS_NAMES: [&str; 5] = [
    "Red Landing",
    "New Hearth",
    "Rust Harbor",
    "Second Home",
    "Dust Haven",
];
const SHIPS: [&str; 8] = [
    "Second Dawn",
    "First Light",
    "Long Patience",
    "Far Hearth",
    "Open Door",
    "Wide Harbor",
    "Slow Dove",
    "Last Orchard",
];
const MOVEMENT_WORDS: [&str; 8] = [
    "Open", "Quiet", "Common", "Honest", "Plain", "Free", "Shared", "Awake",
];
const MOVEMENT_NOUNS: [&str; 8] = [
    "Hands", "Voices", "Ledger", "Tide", "Square", "Signal", "Circle", "Record",
];

/// The step of the race now under way.
#[derive(Clone)]
struct Project {
    step: u8,
    lead: u16,
    rival: u16,
    partners: Vec<u16>,
    ready: i32,
    setbacks: u8,
}

/// People living on the Moon or on Mars.
struct Colony {
    site: u16,
    moon: bool,
    founded: i32,
    people: f64,
    asked: i32,
    free: bool,
    last_news: i32,
    last_crisis: i32,
}

/// An idea crossing the world.
struct Movement {
    name: String,
    /// Realms still to be reached, with the year it gets there.
    coming: Vec<(u16, i32)>,
    logged: u8,
}

#[derive(Default)]
pub struct SpaceState {
    /// Realm to the launch pad it built.
    pads: BTreeMap<u16, u16>,
    /// Realm to its satellite series: name and how many it has launched.
    series: BTreeMap<u16, (String, u32)>,
    /// Sites that end by themselves, with the year.
    expiry: BTreeMap<u16, i32>,
    /// Standing satellites of each realm. Counted again every year.
    dishes: BTreeMap<u16, u32>,
    satellites: u32,
    pads_built: u32,
    first_satellite: i32,
    /// Steps of the race already done.
    done: u8,
    ships: u8,
    last_step: i32,
    project: Option<Project>,
    colonies: Vec<Colony>,
    info_year: i32,
    movement: Option<Movement>,
    next_movement: i32,
    movements: u32,
    /// Realm to the year its mood ends and how much stability it adds.
    moods: BTreeMap<u16, (i32, f64)>,
    /// Realm to the year it began mining asteroids.
    miners: BTreeMap<u16, i32>,
    /// Realms that have ever begun mining asteroids.
    asteroids: u32,
    /// Realm to the year its orbital solar farm began beaming power home.
    solar: BTreeMap<u16, i32>,
    web: i32,
    /// Bits of the one-time events that have happened.
    firsts: u8,
    alarm: i32,
}

impl SpaceState {
    pub fn hash(&self, hasher: &mut StateHasher) {
        hasher.u32(self.pads.len() as u32);
        for (&civ, &site) in &self.pads {
            hasher.u16(civ);
            hasher.u16(site);
        }
        hasher.u32(self.series.len() as u32);
        for (&civ, (name, count)) in &self.series {
            hasher.u16(civ);
            hasher.str(name);
            hasher.u32(*count);
        }
        hasher.u32(self.expiry.len() as u32);
        for (&site, &year) in &self.expiry {
            hasher.u16(site);
            hasher.i32(year);
        }
        hasher.u32(self.dishes.len() as u32);
        for (&civ, &count) in &self.dishes {
            hasher.u16(civ);
            hasher.u32(count);
        }
        for number in [
            self.pads_built,
            self.satellites,
            u32::from(self.done),
            u32::from(self.ships),
        ] {
            hasher.u32(number);
        }
        for year in [self.first_satellite, self.last_step, self.info_year] {
            hasher.i32(year);
        }
        if let Some(p) = &self.project {
            hasher.u32(u32::from(p.step));
            hasher.u16(p.lead);
            hasher.u16(p.rival);
            hasher.u32(p.partners.len() as u32);
            p.partners.iter().for_each(|&c| hasher.u16(c));
            hasher.i32(p.ready);
            hasher.u32(u32::from(p.setbacks));
        }
        hasher.u32(self.colonies.len() as u32);
        for c in &self.colonies {
            hasher.u16(c.site);
            hasher.u32(u32::from(c.moon) + 2 * u32::from(c.free));
            hasher.f64(c.people);
            for year in [c.founded, c.asked, c.last_news, c.last_crisis] {
                hasher.i32(year);
            }
        }
        if let Some(m) = &self.movement {
            hasher.str(&m.name);
            hasher.u32(u32::from(m.logged));
            hasher.u32(m.coming.len() as u32);
            for &(civ, year) in &m.coming {
                hasher.u16(civ);
                hasher.i32(year);
            }
        }
        hasher.i32(self.next_movement);
        hasher.u32(self.movements);
        hasher.u32(self.moods.len() as u32);
        for (&civ, &(until, amount)) in &self.moods {
            hasher.u16(civ);
            hasher.i32(until);
            hasher.f64(amount);
        }
        hasher.u32(self.miners.len() as u32);
        for (&civ, &year) in &self.miners {
            hasher.u16(civ);
            hasher.i32(year);
        }
        hasher.u32(self.solar.len() as u32);
        for (&civ, &year) in &self.solar {
            hasher.u16(civ);
            hasher.i32(year);
        }
        hasher.u32(self.asteroids);
        hasher.i32(self.web);
        hasher.u32(u32::from(self.firsts));
        hasher.i32(self.alarm);
    }
}

/// 4000 becomes "4,000".
pub(crate) fn grouped(number: u32) -> String {
    let digits = number.to_string();
    let mut text = String::new();
    for (index, digit) in digits.chars().enumerate() {
        if index > 0 && (digits.len() - index).is_multiple_of(3) {
            text.push(',');
        }
        text.push(digit);
    }
    text
}

impl History {
    /// Runs once, when the world is made.
    pub fn begin_space(&mut self) {}

    /// Runs every year.
    pub fn reach_for_space(&mut self) {
        if self.furthest < age::MODERN {
            return;
        }
        let year = self.year;
        self.space.moods.retain(|_, &mut (until, _)| until > year);
        self.mend_space_sites();
        self.build_pads();
        self.launch_satellites();
        self.run_race();
        self.mine_asteroids();
        self.build_solar_farms();
        self.run_colonies();
        self.run_information();
    }

    pub fn space_effect(&self, civ: u16) -> Effect {
        let mut effect = Effect::NONE;
        if let Some(&(until, amount)) = self.space.moods.get(&civ)
            && until > self.year
        {
            effect.stability = amount;
        }
        if self.space.web != 0 && self.civ(civ).age >= age::INFORMATION {
            effect.learning *= 1.04;
            effect.wealth *= 1.03;
        }
        if let Some(&dishes) = self.space.dishes.get(&civ) {
            let more = 1.0 + 0.01 * f64::from(dishes.min(4));
            effect.learning *= more;
            effect.wealth *= more;
        }
        if self.space.miners.contains_key(&civ) {
            effect.wealth *= 1.05;
        }
        if self.space.solar.contains_key(&civ) {
            effect.wealth *= 1.05;
        }
        effect
    }

    // ---- Sites ----

    /// Ends what is over and gives sites of fallen realms to someone alive. Runs in
    /// the space step; a realm that falls later in the same tick is mended next year.
    pub fn mend_space_sites(&mut self) {
        let year = self.year;
        let due: Vec<u16> = (self.space.expiry.iter())
            .filter(|&(_, &end)| end <= year)
            .map(|(&site, _)| site)
            .collect();
        for site in due {
            self.space.expiry.remove(&site);
            self.end_site(site);
        }
        let fallen: Vec<u16> = self
            .space
            .pads
            .keys()
            .copied()
            .filter(|&civ| !self.is_alive(civ))
            .collect();
        for civ in fallen {
            if let Some(site) = self.space.pads.remove(&civ) {
                self.end_site(site);
            }
        }
        self.space.dishes.clear();
        for index in 1..self.sites.len() {
            let site = &self.sites[index];
            if site.ended_year.is_some() || self.is_alive(site.civ) {
                if site.kind == site_kind::SATELLITE && site.ended_year.is_none() {
                    *self.space.dishes.entry(site.civ).or_insert(0) += 1;
                }
                continue;
            }
            match site.kind {
                site_kind::SATELLITE | site_kind::LAUNCH_PAD => self.end_site(index as u16),
                site_kind::STATION | site_kind::MOON_BASE | site_kind::MARS_COLONY => {
                    self.pass_on_site(index as u16);
                }
                _ => {}
            }
        }
    }

    /// The strongest other realm takes over, or the site is lost.
    fn pass_on_site(&mut self, site: u16) {
        let old = self.sites[site as usize].civ;
        let heir = (self.realms().into_iter()).max_by(|&a, &b| {
            let (a, b) = (self.civ(a), self.civ(b));
            (f64::from(a.age) + a.knowledge)
                .total_cmp(&(f64::from(b.age) + b.knowledge))
                .then(b.founded.cmp(&a.founded))
        });
        let Some(heir) = heir else {
            self.end_site(site);
            return;
        };
        self.sites[site as usize].civ = heir;
        let (name, old_name, heir_name) = (
            self.sites[site as usize].name.clone(),
            self.civ(old).name.clone(),
            self.civ(heir).name.clone(),
        );
        let home = self.civ(heir).home;
        let text = match self.dice.space.below(3) {
            0 => format!("After *{old_name}* fell, *{heir_name}* took over *{name}*."),
            1 => format!("*{name}* lost its home world *{old_name}* and turned to *{heir_name}*."),
            _ => format!(
                "*{heir_name}* sent supplies to *{name}* and took it in after *{old_name}*."
            ),
        };
        self.log(event::EXPLORATION, &[heir, old], home, false, text);
        self.set_last_why(0, "its home world was lost");
    }

    // ---- Launch pads and satellites ----

    fn build_pads(&mut self) {
        if self.space.pads_built as usize >= MOST_PADS {
            return;
        }
        for id in self.realms() {
            if self.space.pads_built as usize >= MOST_PADS {
                return;
            }
            if self.civ(id).knowledge < 5.4 || self.space.pads.contains_key(&id) {
                continue;
            }
            if !self.dice.space.chance(0.12) {
                continue;
            }
            let Some(region) = self.pad_region(id) else {
                continue;
            };
            let name = format!("{} Spaceport", self.region_name(region));
            let site = self.add_site(site_kind::LAUNCH_PAD, id, region, name.clone());
            self.space.pads.insert(id, site);
            self.space.pads_built += 1;
            let civ = self.civ(id).name.clone();
            let text = match self.dice.space.below(3) {
                0 => format!("*{civ}* built the launch site *{name}* where the sky is widest."),
                1 => format!("*{civ}* cleared a coast for rockets and named it *{name}*."),
                _ => format!("The first rockets of *{civ}* stood on *{name}*, near the equator."),
            };
            self.log(event::EXPLORATION, &[id], region, false, text);
            self.set_last_why(0, "rockets needed a place to rise from");
        }
    }

    /// Near the middle of the map, on a coast, with few people around.
    fn pad_region(&self, id: u16) -> Option<u16> {
        let regions = self.regions_of(id);
        let density = |r: u16| {
            self.people[r as usize] / f64::from(self.world.regions[r as usize].area.max(1))
        };
        let crowd = regions.iter().map(|&r| density(r)).fold(1e-9, f64::max);
        let middle = f64::from(crate::contract::HEIGHT) / 2.0;
        let mut best: Option<(f64, u16)> = None;
        for region in regions {
            let land = &self.world.regions[region as usize];
            let north = (f64::from(land.y) - middle).abs() / middle;
            let score = 2.0 * (1.0 - north)
                + f64::from(u8::from(land.coast))
                + (1.0 - density(region) / crowd)
                + 0.5 * f64::from(u8::from(self.settled[region as usize] == 0));
            if best.is_none_or(|(most, _)| score > most) {
                best = Some((score, region));
            }
        }
        best.map(|(_, region)| region)
    }

    fn launch_satellites(&mut self) {
        if self.space.satellites >= MOST_SATELLITES {
            return;
        }
        let pads: Vec<u16> = self.space.pads.keys().copied().collect();
        for id in pads {
            if self.space.satellites >= MOST_SATELLITES {
                return;
            }
            let know = self.civ(id).knowledge;
            if know < 5.5 {
                continue;
            }
            let first = self.space.satellites == 0;
            let odds = if first {
                0.15
            } else {
                0.005 + 0.002 * (know - 5.5).clamp(0.0, 2.0)
            };
            let launched = self.space.series.get(&id).map_or(0, |s| s.1);
            if launched >= 6 || !self.dice.space.chance(odds) {
                continue;
            }
            self.launch_satellite(id, first);
        }
    }

    fn launch_satellite(&mut self, id: u16, first: bool) {
        if !self.space.series.contains_key(&id) {
            let series = self.namer.special(|rng| (*rng.pick(&SERIES)).to_owned());
            self.space.series.insert(id, (series, 0));
        }
        let entry = self.space.series.get_mut(&id).expect("series just made");
        entry.1 += 1;
        let name = format!("{} {}", entry.0, entry.1);
        let number = entry.1;
        let site = self.add_site(site_kind::SATELLITE, id, 0, name.clone());
        if self.dice.space.chance(0.5) {
            let life = self.dice.space.between(15, 40);
            self.space.expiry.insert(site, self.year + life);
        }
        self.space.satellites += 1;
        *self.space.dishes.entry(id).or_insert(0) += 1;
        let total = self.space.satellites;
        let civ = self.civ(id).name.clone();
        let home = self.civ(id).home;
        if first {
            self.space.first_satellite = self.year;
            let text = match self.dice.space.below(3) {
                0 => format!("*{civ}* put *{name}* in orbit, the first satellite of the world."),
                1 => format!(
                    "*{name}*, a small machine of *{civ}*, was the first thing made by people to circle the Earth."
                ),
                _ => format!(
                    "A rocket of *{civ}* lifted *{name}* above the air, and it kept circling."
                ),
            };
            let event = self.log(event::EXPLORATION, &[id], home, true, text);
            self.set_last_why(0, "rockets strong enough to reach orbit");
            self.mark_epoch(event);
            self.mark_key(id, event);
        } else if number == 1 || total.is_multiple_of(10) {
            let text = if number == 1 {
                format!("*{civ}* launched its first satellite, *{name}*.")
            } else {
                format!(
                    "There were now {total} satellites ever launched, the latest *{name}* of *{civ}*."
                )
            };
            self.log(event::EXPLORATION, &[id], home, false, text);
            self.set_last_why(0, "rockets strong enough to reach orbit");
        }
    }

    // ---- The race ----

    /// Knowledge, with size and wealth to break ties between realms.
    fn space_rank(&self, id: u16) -> f64 {
        let civ = self.civ(id);
        civ.knowledge + 0.03 * libm::log(1.0 + civ.population * civ.wealth)
    }

    fn run_race(&mut self) {
        if self.space.satellites == 0 || self.space.done > SHIP {
            return;
        }
        let Some(mut project) = self.space.project.take() else {
            self.begin_project();
            return;
        };
        if !self.is_alive(project.lead) {
            return;
        }
        if project.setbacks < 3 && self.dice.space.chance(0.05) {
            project.setbacks += 1;
            project.ready += self.dice.space.between(2, 5);
            self.setback(&project);
        }
        if self.year >= project.ready {
            self.finish_project(&project);
        } else {
            self.space.project = Some(project);
        }
    }

    fn begin_project(&mut self) {
        let step = self.space.done;
        let wait = if step == SHIP { 15 } else { 5 };
        if self.year < self.space.last_step + wait || !self.dice.space.chance(0.25) {
            return;
        }
        let mut able: Vec<u16> = self
            .space
            .pads
            .keys()
            .copied()
            .filter(|&id| self.civ(id).knowledge >= NEEDS[step as usize] - 0.4)
            .collect();
        able.sort_by(|&a, &b| {
            self.space_rank(b)
                .total_cmp(&self.space_rank(a))
                .then(a.cmp(&b))
        });
        let Some(&lead) = able.first() else { return };
        if self.civ(lead).knowledge < NEEDS[step as usize] {
            return;
        }
        let rival = able.get(1).copied().unwrap_or(0);
        let partners = if step >= STATION {
            self.partners_of(lead, rival)
        } else {
            Vec::new()
        };
        let civ = self.civ(lead);
        let size = libm::log(1.0 + civ.population * civ.wealth);
        let pace = libm::pow(18.0 / size.max(1.0), 0.4).clamp(0.7, 1.5);
        let years = (YEARS[step as usize] * pace) as i32 + self.dice.space.between(0, 4);
        let project = Project {
            step,
            lead,
            rival: if partners.is_empty() { rival } else { 0 },
            partners,
            ready: self.year + years,
            setbacks: 0,
        };
        self.announce_project(&project);
        self.space.project = Some(project);
    }

    /// Allies, or members of one bloc, who share the work.
    fn partners_of(&mut self, lead: u16, rival: u16) -> Vec<u16> {
        let mut partners = Vec::new();
        for other in self.realms() {
            if other == lead || other == rival || self.civ(other).age < age::MODERN {
                continue;
            }
            let key = (lead.min(other), lead.max(other));
            let allied = self
                .pacts
                .get(&key)
                .is_some_and(|p| p.status == status::ALLIED);
            let bloc = (self.blocs.blocs.iter()).any(|b| {
                b.ended_year.is_none() && b.members.contains(&lead) && b.members.contains(&other)
            });
            if allied || bloc {
                partners.push(other);
            }
            if partners.len() == 2 {
                break;
            }
        }
        partners
    }

    fn what(step: u8) -> &'static str {
        match step {
            ORBIT => "a person in orbit",
            MOON => "a landing on the Moon",
            STATION => "a station in orbit",
            MOON_BASE => "a base on the Moon",
            MARS => "a colony on Mars",
            _ => "a ship for another sun",
        }
    }

    fn announce_project(&mut self, p: &Project) {
        let what = Self::what(p.step);
        let lead = self.civ(p.lead).name.clone();
        let home = self.civ(p.lead).home;
        let mut civs = vec![p.lead];
        let text = if let Some(&partner) = p.partners.first() {
            civs.push(partner);
            let other = self.civ(partner).name.clone();
            match self.dice.space.below(3) {
                0 => format!("*{lead}* and *{other}* pooled money and engineers for {what}."),
                1 => format!("*{lead}* and its ally *{other}* began work together on {what}."),
                _ => format!("Two friends, *{lead}* and *{other}*, agreed to share {what}."),
            }
        } else if p.rival != 0 {
            civs.push(p.rival);
            let rival = self.civ(p.rival).name.clone();
            match self.dice.space.below(3) {
                0 => format!("*{lead}* and *{rival}* each set out to be first to {what}."),
                1 => format!("Eyeing *{rival}*, *{lead}* put its budget behind {what}."),
                _ => format!("*{rival}* matched *{lead}* in a race for {what}."),
            }
        } else {
            format!("*{lead}* began work on {what}.")
        };
        self.log(event::EXPLORATION, &civs, home, false, text);
        self.set_last_why(0, "a rival racing for the same goal");
    }

    fn setback(&mut self, p: &Project) {
        if self.dice.space.chance(0.7) {
            return;
        }
        let lead = self.civ(p.lead).name.clone();
        let home = self.civ(p.lead).home;
        let what = Self::what(p.step);
        if p.step > ORBIT && self.dice.space.chance(0.4) {
            let hero = self.add_person(person_kind::EXPLORER, p.lead, "", 38);
            self.person_mut(hero).note = "who died testing a spacecraft".to_owned();
            self.end_person(hero);
            let name = self.full_name(hero);
            let text = match self.dice.space.below(3) {
                0 => format!(
                    "*{name}* died in a test for *{lead}*, and the work on {what} stopped for a season."
                ),
                1 => {
                    format!("Fire took *{name}* and two others of *{lead}*, but the work went on.")
                }
                _ => format!(
                    "*{lead}* buried *{name}*, lost in a failed launch, and kept its plan for {what}."
                ),
            };
            self.log(event::EXPLORATION, &[p.lead], home, true, text);
            self.set_last_why(0, "rockets are dangerous to fly");
            return;
        }
        let text = match self.dice.space.below(3) {
            0 => format!("A rocket of *{lead}* blew up on the pad, and {what} slipped by years."),
            1 => format!("*{lead}* lost a craft on its way up and delayed {what}."),
            _ => format!("Bad welds grounded the fleet of *{lead}*, and {what} had to wait."),
        };
        self.log(event::EXPLORATION, &[p.lead], home, false, text);
        self.set_last_why(0, "rockets are dangerous to build");
    }

    fn finish_project(&mut self, p: &Project) {
        let lead = p.lead;
        // A rival that is close behind sometimes gets there first.
        let beaten = p.rival != 0 && self.is_alive(p.rival) && self.dice.space.chance(0.2);
        let winner = if beaten { p.rival } else { lead };
        let (name, home) = (self.civ(winner).name.clone(), self.civ(winner).home);
        let mut civs = vec![winner];
        civs.extend(p.partners.iter().copied().filter(|&c| self.is_alive(c)));
        civs.truncate(3);
        let loser = if beaten {
            self.civ(lead).name.clone()
        } else {
            String::new()
        };
        let year = self.year;
        match p.step {
            ORBIT | MOON => self.person_goes(p.step, winner, &name, &loser, home),
            STATION => {
                let station = self.namer.special(|rng| (*rng.pick(&STATIONS)).to_owned());
                self.add_site(site_kind::STATION, winner, 0, station.clone());
                let text = if civs.len() > 1 {
                    let names: Vec<String> = civs
                        .iter()
                        .map(|&c| format!("*{}*", self.civ(c).name))
                        .collect();
                    format!(
                        "{} opened the shared station *{station}* in orbit.",
                        names.join(" and ")
                    )
                } else if beaten {
                    format!("*{name}* opened the station *{station}* ahead of *{loser}*.")
                } else {
                    format!(
                        "*{name}* opened the station *{station}*, a home in orbit for crews that came and went."
                    )
                };
                let event = self.log(event::EXPLORATION, &civs, home, true, text);
                self.set_last_why(0, "years of work in orbit paid off");
                self.mark_key(winner, event);
            }
            MOON_BASE | MARS => {
                let moon = p.step == MOON_BASE;
                let place = self.namer.special(|rng| {
                    let list: &[&str] = if moon { &MOON_BASES } else { &MARS_NAMES };
                    (*rng.pick(list)).to_owned()
                });
                let kind = if moon {
                    site_kind::MOON_BASE
                } else {
                    site_kind::MARS_COLONY
                };
                let site = self.add_site(kind, winner, 0, place.clone());
                let people = if moon { 40.0 } else { 120.0 };
                self.space.colonies.push(Colony {
                    site,
                    moon,
                    founded: year,
                    people,
                    asked: 0,
                    free: false,
                    last_news: year,
                    last_crisis: year,
                });
                let text = match (moon, self.dice.space.below(3)) {
                    (true, 0) => format!(
                        "*{name}* founded *{place}* on the Moon, under domes of dust-proof glass."
                    ),
                    (true, 1) => format!(
                        "The first people to live on the Moon came from *{name}* and built *{place}*."
                    ),
                    (true, _) => {
                        format!("*{place}* opened on the Moon with 40 people sent by *{name}*.")
                    }
                    (false, 0) => format!(
                        "*{name}* settled Mars. The first town was *{place}*, with 120 people."
                    ),
                    (false, 1) => format!(
                        "After years in transit, settlers of *{name}* founded *{place}* on Mars."
                    ),
                    (false, _) => format!(
                        "*{place}* was the first home of people on another world, built by *{name}*."
                    ),
                };
                let event = self.log(event::EXPLORATION, &civs, home, true, text);
                self.set_last_why(0, "years of work toward the Moon paid off");
                self.mark_key(winner, event);
                if !moon {
                    self.mark_epoch(event);
                }
            }
            _ => self.ship_leaves(winner, &name, home),
        }
        self.space.last_step = year;
        if p.step < SHIP {
            self.space.done += 1;
        } else {
            self.space.ships += 1;
            if self.space.ships >= MOST_SHIPS {
                self.space.done = SHIP + 1;
            }
        }
    }

    /// The first person in orbit and the first on the Moon.
    fn person_goes(&mut self, step: u8, winner: u16, name: &str, loser: &str, home: u16) {
        let hero = self.add_person(person_kind::EXPLORER, winner, "", 34);
        let (note, text) = if step == ORBIT {
            let hero_name = self.full_name(hero);
            let text = match (loser.is_empty(), self.dice.space.below(2)) {
                (false, _) => format!(
                    "*{hero_name}* of *{name}* was the first person in orbit, weeks ahead of *{loser}*."
                ),
                (true, 0) => format!("*{hero_name}* of *{name}* became the first person in orbit."),
                (true, _) => format!(
                    "*{name}* sent *{hero_name}* around the Earth, the first person to see it whole."
                ),
            };
            ("the first person in orbit", text)
        } else {
            let hero_name = self.full_name(hero);
            let text = match (loser.is_empty(), self.dice.space.below(2)) {
                (false, _) => format!(
                    "*{hero_name}* of *{name}* stood on the Moon first, ahead of *{loser}*."
                ),
                (true, 0) => {
                    format!("*{hero_name}* of *{name}* was the first person to walk on the Moon.")
                }
                (true, _) => format!(
                    "*{name}* landed *{hero_name}* on the Moon, and the whole world watched."
                ),
            };
            ("the first to walk on the Moon", text)
        };
        self.person_mut(hero).note = note.to_owned();
        let event = self.log(event::EXPLORATION, &[winner], home, true, text);
        self.set_last_why(0, "years of work in the space race paid off");
        self.mark_key(winner, event);
        if step == MOON {
            self.mark_epoch(event);
        }
    }

    fn ship_leaves(&mut self, winner: u16, name: &str, home: u16) {
        let ship = self.namer.special(|rng| (*rng.pick(&SHIPS)).to_owned());
        let people = self.dice.space.between(20, 60) as u32 * 100;
        let site = self.add_site(site_kind::COLONY_SHIP, winner, 0, ship.clone());
        let stay = self.dice.space.between(3, 8);
        self.space.expiry.insert(site, self.year + stay);
        let text = format!(
            "The ship *{ship}* of *{name}* left for another sun with {} people aboard.",
            grouped(people)
        );
        let event = self.log(event::EXPLORATION, &[winner], home, true, text);
        self.set_last_why(0, "the world could now leave its home");
        self.mark_key(winner, event);
        if self.space.ships == 0 {
            self.mark_epoch(event);
        }
    }

    // ---- Asteroid mining ----

    /// Once a station is in orbit, realms with a launch pad and the knowledge of the
    /// space age begin mining asteroids for metal and water.
    fn mine_asteroids(&mut self) {
        let fallen: Vec<u16> = (self.space.miners.keys())
            .copied()
            .filter(|&id| !self.is_alive(id))
            .collect();
        for id in fallen {
            self.space.miners.remove(&id);
        }
        if self.furthest < age::SPACE || self.space.done <= STATION {
            return;
        }
        let ready: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&id| {
                !self.space.miners.contains_key(&id)
                    && self.space.pads.contains_key(&id)
                    && self.civ(id).knowledge >= f64::from(age::SPACE)
            })
            .collect();
        for id in ready {
            if self.dice.space.chance(0.04) {
                self.start_asteroid_mining(id);
            }
        }
    }

    fn start_asteroid_mining(&mut self, id: u16) {
        let year = self.year;
        let first = self.space.asteroids == 0;
        self.space.miners.insert(id, year);
        self.space.asteroids += 1;
        let (civ, home) = (self.civ(id).name.clone(), self.civ(id).home);
        let text = if first {
            match self.dice.space.below(3) {
                0 => format!(
                    "*{civ}* sent its first mining ship to an asteroid for metals and water."
                ),
                1 => format!(
                    "Miners of *{civ}* reached the first asteroid and brought back metal and ice."
                ),
                _ => format!("*{civ}* began asteroid mining, tapping metal and water in the belt."),
            }
        } else {
            match self.dice.space.below(3) {
                0 => format!("*{civ}* began mining asteroids for metals and water."),
                1 => format!("A fleet of *{civ}* reached the asteroids to mine metal and ice."),
                _ => format!("*{civ}* joined the asteroid miners, hauling ore and water home."),
            }
        };
        let event = self.log(event::EXPLORATION, &[id], home, first, text);
        self.set_last_why(0, "metals and water were scarce at home");
        if first {
            self.mark_epoch(event);
            self.mark_key(id, event);
        }
    }

    // ---- Orbital solar farms ----

    /// Once a station is in orbit, realms of the space age with a launch pad may
    /// build solar farms in orbit and beam power down to their cities.
    fn build_solar_farms(&mut self) {
        let fallen: Vec<u16> = (self.space.solar.keys())
            .copied()
            .filter(|&id| !self.is_alive(id))
            .collect();
        for id in fallen {
            self.space.solar.remove(&id);
        }
        if self.furthest < age::SPACE || self.space.done <= STATION {
            return;
        }
        let ready: Vec<u16> = self
            .realms()
            .into_iter()
            .filter(|&id| {
                !self.space.solar.contains_key(&id)
                    && self.space.pads.contains_key(&id)
                    && self.civ(id).knowledge >= f64::from(age::SPACE)
            })
            .collect();
        for id in ready {
            if self.dice.space.chance(0.04) {
                self.start_solar_farm(id);
            }
        }
    }

    fn start_solar_farm(&mut self, id: u16) {
        let year = self.year;
        let first = self.space.solar.is_empty();
        self.space.solar.insert(id, year);
        let (civ, home) = (self.civ(id).name.clone(), self.civ(id).home);
        let text = if first {
            match self.dice.space.below(3) {
                0 => format!("*{civ}* opened the first solar farm in orbit and beamed power home."),
                1 => format!("Orbiting solar mirrors of *{civ}* sent power down to its cities."),
                _ => format!("*{civ}* built a solar farm above the clouds to power its cities."),
            }
        } else {
            match self.dice.space.below(3) {
                0 => format!("*{civ}* raised another solar farm in orbit and beamed power home."),
                1 => {
                    format!("A new solar farm of *{civ}* turned sunlight into power for its grid.")
                }
                _ => format!("Engineers of *{civ}* sent power from a solar farm in orbit."),
            }
        };
        let event = self.log(event::EXPLORATION, &[id], home, first, text);
        self.set_last_why(0, "endless sunlight in orbit");
        if first {
            self.mark_epoch(event);
            self.mark_key(id, event);
        }
    }

    // ---- Moon and Mars ----

    fn run_colonies(&mut self) {
        for index in 0..self.space.colonies.len() {
            let site = self.space.colonies[index].site;
            if self.sites[site as usize].ended_year.is_some() {
                continue;
            }
            let c = &mut self.space.colonies[index];
            let cap = if c.moon { 30_000.0 } else { 200_000.0 };
            c.people += c.people * 0.035 * (1.0 - c.people / cap);
            let (founded, people, asked, free, moon) =
                (c.founded, c.people, c.asked, c.free, c.moon);
            let wants = if moon { 2_000.0 } else { 4_000.0 };
            let year = self.year;
            if asked == 0 && year - founded >= 35 && people >= wants {
                self.space.colonies[index].asked = year;
                self.colony_asks(index);
            } else if asked > 0 && !free && year - asked == 12 {
                self.colony_answer(index);
            }
            self.colony_news(index);
        }
    }

    fn colony_text(&self, index: usize) -> (u16, String, u16) {
        let site = &self.sites[self.space.colonies[index].site as usize];
        (site.civ, site.name.clone(), self.civ(site.civ).home)
    }

    fn colony_asks(&mut self, index: usize) {
        let (civ, place, home) = self.colony_text(index);
        let name = self.civ(civ).name.clone();
        let text = match self.dice.space.below(3) {
            0 => format!("The people of *{place}* asked *{name}* for a government of their own."),
            1 => {
                format!("*{place}* sent a petition to *{name}*: self-rule, or an end to its taxes.")
            }
            _ => format!(
                "Born far from *{name}*, the people of *{place}* asked to run their own affairs."
            ),
        };
        self.log(event::POLITICS, &[civ], home, false, text);
        self.set_last_why(0, "a colony far away that paid taxes");
    }

    fn colony_answer(&mut self, index: usize) {
        let (civ, place, home) = self.colony_text(index);
        let name = self.civ(civ).name.clone();
        let year = self.year;
        let grant = self.civ(civ).stability > 0.4 && self.dice.space.chance(0.6);
        let text = if grant {
            self.space.colonies[index].free = true;
            match self.dice.space.below(3) {
                0 => format!(
                    "*{name}* granted *{place}* self-rule, and kept the supply ships coming."
                ),
                1 => format!("*{place}* became a free colony under a charter from *{name}*."),
                _ => format!("After talks, *{name}* let *{place}* choose its own council."),
            }
        } else {
            self.space.moods.insert(civ, (year + 6, -0.05));
            match self.dice.space.below(3) {
                0 => format!("*{name}* refused *{place}* self-rule, and its workers struck."),
                1 => format!(
                    "The council of *{name}* said no to *{place}*, and anger grew over the air link."
                ),
                _ => format!("*{place}* was told to wait. *{name}* feared losing it."),
            }
        };
        self.log(event::POLITICS, &[civ], home, false, text);
        self.set_last_why(
            0,
            if grant {
                "a steady government willing to let go"
            } else {
                "fear of losing the colony"
            },
        );
    }

    fn colony_news(&mut self, index: usize) {
        let c = &self.space.colonies[index];
        let (people, news, crisis, founded) = (c.people, c.last_news, c.last_crisis, c.founded);
        let year = self.year;
        let (civ, place, home) = self.colony_text(index);
        let name = self.civ(civ).name.clone();
        if year - crisis > 25 && year - founded > 15 && self.dice.space.chance(0.008) {
            self.space.colonies[index].last_crisis = year;
            let loss = self.dice.space.range(0.08, 0.2);
            self.space.colonies[index].people *= 1.0 - loss;
            self.space.moods.insert(civ, (year + 5, -0.04));
            let text = match self.dice.space.below(4) {
                0 => format!(
                    "The air plant of *{place}* failed, and many died before *{name}* sent help."
                ),
                1 => format!(
                    "A supply ship for *{place}* was lost, and the hungry winter cost lives."
                ),
                2 => format!(
                    "Dust storms buried the farms of *{place}*, and *{name}* argued over the cost of a rescue."
                ),
                _ => format!(
                    "A fire in *{place}* killed one in {} of its people.",
                    (1.0 / loss) as u32
                ),
            };
            self.log(event::EXPLORATION, &[civ], home, true, text);
            self.set_last_why(0, "life far from home is fragile");
        } else if year - news > 10 && self.dice.space.chance(0.015) {
            self.space.colonies[index].last_news = year;
            let count = grouped((people as u32 / 10 * 10).max(10));
            let text = match self.dice.space.below(3) {
                0 => format!("News from *{place}*: about {count} people lived there now."),
                1 => format!("*{place}* reported {count} people and a good harvest under glass."),
                _ => format!(
                    "Messages reached *{name}* from *{place}*, where {count} people made a home."
                ),
            };
            self.log(event::EXPLORATION, &[civ], home, false, text);
            self.set_last_why(0, "the colony kept growing");
        }
    }

    // ---- The information age ----

    fn run_information(&mut self) {
        if self.furthest < age::INFORMATION {
            return;
        }
        let year = self.year;
        let info: Vec<u16> = (self.realms().into_iter())
            .filter(|&id| self.civ(id).age >= age::INFORMATION)
            .collect();
        if info.is_empty() {
            return;
        }
        if self.space.info_year == 0 {
            self.space.info_year = year;
            self.space.next_movement = year + self.dice.space.between(3, 12);
        }
        if self.space.movement.is_some() {
            self.spread_movement();
        } else if year >= self.space.next_movement && info.len() >= 2 {
            self.start_movement(&info);
        }
        self.happen_firsts(&info);
    }

    fn start_movement(&mut self, info: &[u16]) {
        let origin = *self.dice.space.pick(info);
        let name = self.namer.special(|rng| {
            format!(
                "{} {}",
                rng.pick(&MOVEMENT_WORDS),
                rng.pick(&MOVEMENT_NOUNS)
            )
        });
        let mut coming = Vec::new();
        for &id in info.iter().filter(|&&id| id != origin) {
            coming.push((id, self.year + self.dice.space.between(1, 5)));
        }
        let (civ, home) = (self.civ(origin).name.clone(), self.civ(origin).home);
        let text = match self.dice.space.below(3) {
            0 => format!(
                "A movement called *{name}* began in *{civ}* and crossed the screens of the world."
            ),
            1 => format!(
                "*{name}* grew out of a few posts in *{civ}* and reached millions within days."
            ),
            _ => format!(
                "In *{civ}*, a message called *{name}* was copied faster than anyone could answer it."
            ),
        };
        let major = self.space.movements == 0;
        self.log(event::CULTURE, &[origin], home, major, text);
        self.set_last_why(0, "a world joined by screens");
        self.space.movements += 1;
        self.space.movement = Some(Movement {
            name,
            coming,
            logged: 0,
        });
    }

    fn spread_movement(&mut self) {
        let year = self.year;
        let Some(mut movement) = self.space.movement.take() else {
            return;
        };
        let (now, later): (Vec<_>, Vec<_>) = (std::mem::take(&mut movement.coming))
            .into_iter()
            .partition(|&(_, at)| at <= year);
        let now: Vec<u16> = now.into_iter().map(|(id, _)| id).collect();
        movement.coming = later;
        for id in now {
            if self.is_alive(id) {
                self.react_to(id, &mut movement);
            }
        }
        if movement.coming.is_empty() {
            self.space.next_movement = year + self.dice.space.between(30, 55);
        } else {
            self.space.movement = Some(movement);
        }
    }

    /// Steady realms reform, shaky ones riot.
    fn react_to(&mut self, id: u16, movement: &mut Movement) {
        let stability = self.civ(id).stability;
        let year = self.year;
        let (civ, home) = (self.civ(id).name.clone(), self.civ(id).home);
        let name = movement.name.clone();
        let (mood, text) = if stability >= 0.6 {
            let lift = self.dice.space.range(0.02, 0.05);
            let years = self.dice.space.between(3, 8);
            let text = match self.dice.space.below(3) {
                0 => format!("*{civ}* answered *{name}* with reforms, and calm held."),
                1 => format!("The government of *{civ}* took up *{name}* and opened its books."),
                _ => format!(
                    "*{name}* arrived in *{civ}*, where councils listened and changed some laws."
                ),
            };
            ((years, lift), text)
        } else {
            let hit = if stability < 0.4 {
                -0.1
            } else {
                self.dice.space.range(-0.07, -0.03)
            };
            let years = self.dice.space.between(3, 6);
            let text = match self.dice.space.below(3) {
                0 => format!(
                    "*{name}* filled the squares of *{civ}*, and the streets were not calm for years."
                ),
                1 => format!("Crowds in *{civ}* took up *{name}* against a weak government."),
                _ => format!("In *{civ}*, *{name}* turned old grievances into marches."),
            };
            ((years, hit), text)
        };
        self.space.moods.insert(id, (year + mood.0, mood.1));
        if movement.logged < 2 {
            movement.logged += 1;
            self.log(event::POLITICS, &[id], home, mood.1 < -0.09, text);
            self.set_last_why(0, "old grievances and a weak government");
        }
    }

    /// Two most advanced realms of the information age.
    fn leaders(&self, info: &[u16]) -> Vec<u16> {
        let mut leaders = info.to_vec();
        leaders.sort_by(|&a, &b| {
            self.space_rank(b)
                .total_cmp(&self.space_rank(a))
                .then(a.cmp(&b))
        });
        leaders.truncate(2);
        leaders
    }

    /// The global web, a leak, thinking machines, a seed vault and two false alarms.
    fn happen_firsts(&mut self, info: &[u16]) {
        let year = self.year;
        let leaders = self.leaders(info);
        let top = leaders[0];
        let (name, home) = (self.civ(top).name.clone(), self.civ(top).home);
        let second = leaders.get(1).copied().unwrap_or(top);
        let other = self.civ(second).name.clone();
        let space = &self.space;
        let (web, firsts) = (space.web, space.firsts);
        let since = year - space.info_year;
        if web == 0 {
            if since >= 6 && info.len() >= 2 && self.dice.space.chance(0.15) {
                self.space.web = year;
                let mut text = match self.dice.space.below(3) {
                    0 => format!(
                        "A web of cables and satellites joined *{name}*, *{other}* and the rest into one network."
                    ),
                    1 => format!(
                        "The global web went live, led by *{name}* and *{other}*: every school and shop could reach every other."
                    ),
                    _ => format!(
                        "*{name}* and *{other}* linked their networks, and soon the whole world was on the web."
                    ),
                };
                if text.chars().count() > 120 {
                    text = format!("*{name}* and *{other}* linked the world on the web.");
                }
                if text.chars().count() > 120 {
                    text = "The global web went live.".to_owned();
                }
                let event = self.log(event::CULTURE, &[top, second], home, true, text);
                self.set_last_why(0, "cables and satellites joined the world");
                self.mark_epoch(event);
            }
            return;
        }
        let draw = self.dice.space.fraction();
        let bit = |n: u8| firsts & (1 << n) != 0;
        let mut set = None;
        if !bit(0) && year - web >= 12 && draw < 0.04 {
            let who = *self.dice.space.pick(info);
            let (civ, at) = (self.civ(who).name.clone(), self.civ(who).home);
            let text = match self.dice.space.below(3) {
                0 => format!(
                    "A leaked archive cost a minister of *{civ}* his post and shook its parties."
                ),
                1 => format!(
                    "Secret papers of *{civ}* spread over the web, and a minister resigned in a week."
                ),
                _ => format!(
                    "A clerk in *{civ}* leaked the files, and a minister fell before the story was a day old."
                ),
            };
            self.log(event::POLITICS, &[who], at, false, text);
            self.set_last_why(0, "secrets spread fast on the web");
            set = Some(0);
        } else if !bit(1) && self.civ(top).knowledge >= 6.35 && draw < 0.05 {
            let text = match self.dice.space.below(3) {
                0 => format!(
                    "Machines that could write, draw and reason went on sale in *{name}*, and clerks feared for their work."
                ),
                1 => format!(
                    "In *{name}*, engineers built thinking machines that answered like people."
                ),
                _ => format!(
                    "*{name}* gave the world machines that think, and argued about whether they should."
                ),
            };
            let event = self.log(event::CULTURE, &[top], home, true, text);
            self.set_last_why(0, "decades of work on computing machines");
            self.mark_epoch(event);
            set = Some(1);
        } else if !bit(2) && since >= 25 && draw < 0.04 {
            let text = match self.dice.space.below(3) {
                0 => format!(
                    "*{name}* dug a seed vault into a cold mountain and filled it with every crop it knew."
                ),
                1 => format!(
                    "Deep in the ice, *{name}* opened a vault holding seeds from all the world's fields."
                ),
                _ => format!(
                    "A vault of seeds was sealed in *{name}*, to outlast any famine or war."
                ),
            };
            self.log(event::CULTURE, &[top], home, false, text);
            self.set_last_why(0, "fear of a famine or war to come");
            set = Some(2);
        } else if !bit(3)
            && space.satellites > 0
            && year - space.first_satellite >= 25
            && draw < 0.03
        {
            let text = match self.dice.space.below(3) {
                0 => format!(
                    "A signal from deep space set *{name}* and *{other}* talking of visitors, until a broken receiver was blamed."
                ),
                1 => format!(
                    "Listeners in *{name}* heard a pattern in the sky; *{other}* checked and found a fault in the dish."
                ),
                _ => format!(
                    "The world held its breath over a radio message found by *{name}*. It was noise."
                ),
            };
            self.log(event::EXPLORATION, &[top, second], home, false, text);
            self.set_last_why(0, "listeners pointing dishes at the sky");
            self.space.alarm = year;
            set = Some(3);
        } else if bit(3) && !bit(4) && year - space.alarm >= 120 && draw < 0.02 {
            let text = format!(
                "A burst of radio waves crossed the sky above *{name}*, and no one has ever explained it."
            );
            self.log(event::EXPLORATION, &[top], home, false, text);
            self.set_last_why(0, "listeners pointing dishes at the sky");
            set = Some(4);
        }
        if let Some(bit) = set {
            self.space.firsts |= 1 << bit;
        }
    }
}
