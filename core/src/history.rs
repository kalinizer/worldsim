//! The simulation state and the yearly tick. Each system lives in its own module.

use std::collections::BTreeMap;

use crate::{
    contract::{
        self, Changes, HistoryEvent, Holder, Person, START_YEAR, Site, Stat, age, size, stage,
        status,
    },
    diplomacy::Pact,
    effects::Effect,
    hash::StateHasher,
    names::Namer,
    plates::across,
    records::{Sent, hash_records, nobody, nowhere},
    rng::{Rng, Stream},
    worldgen::World,
};

/// No new civ may form or split off once this many are alive. Tribes do not count.
/// The second number applies once oceans can be crossed.
const MOST_CIVS: [usize; 2] = [16, 24];
pub const CIV_COLORS: u8 = 12;

/// Slots of `History::traces`: what kind of earlier event is remembered, and under which key
/// (a civ id, a region id or a packed pair of civs, see `pair_key`).
pub mod trace {
    /// A war declared, by pair.
    pub const WAR: u8 = 0;
    /// A capital lost, by the civ that lost it.
    pub const LOST_CAPITAL: u8 = 1;
    /// A drought or hunger that struck a civ.
    pub const HUNGER: u8 = 2;
    /// A dead ruler, a crown in dispute or a line that died out, by civ.
    pub const SUCCESSION: u8 = 3;
    /// A realm that fell or broke up, by the realm.
    pub const FALL: u8 = 4;
    /// A plague, by region.
    pub const PLAGUE: u8 = 5;
    /// A revolt or coup in a civ.
    pub const UPHEAVAL: u8 = 6;
    /// A new faith or a split in one, by faith.
    pub const FAITH: u8 = 8;
    /// A war lost or peace made, by civ.
    pub const DEFEAT: u8 = 9;
    /// A civ reaching an age, by civ and age (see `age_key`).
    pub const AGE: u8 = 11;
    /// The first civ to make a discovery, by discovery.
    pub const DISCOVERY: u8 = 12;
}

/// A key for a pair of civs, for `History::traces`.
pub fn pair_key(a: u16, b: u16) -> u32 {
    let (a, b) = if a < b { (a, b) } else { (b, a) };
    u32::from(a) << 16 | u32::from(b)
}
/// Settlements keep at least this many cells between them.
const SETTLEMENT_GAP: i32 = 27;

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
    // Set by the systems named here and read by everyone.
    /// `contract::government`, set by politics.rs.
    pub government: u8,
    /// Banner pattern 0 to 5. Changes with revolutions. Set by politics.rs.
    pub flag: u8,
    /// Person id, set by dynasty.rs.
    pub ruler: u32,
    /// State religion, or 0. Set by faith.rs.
    pub faith: u16,
    /// Leading people, set by folk.rs.
    pub folk: u16,
    /// `contract::path`, set by learning.rs.
    pub path: u8,
    /// The civ this one answers to, or 0. Set by voyages.rs and blocs.rs.
    pub overlord: u16,
    /// Wealth per head. About 1 for a tribe, 1,000 for a space age democracy. Set by economy.rs.
    pub wealth: f64,
    /// What the state has saved, in years of its income. Below 0 is debt. Set by economy.rs.
    pub treasury: f64,
    /// A golden age lasts until this year. Set by genius.rs.
    pub golden_until: i32,
    /// Population once per decade, newest last.
    pub record: Vec<u32>,
    /// 0675: war weariness once per decade, 0 to 100, the same length as `record`.
    pub weary_record: Vec<u8>,
    /// 0354: the treasury once per decade, in tenths of a year's income, the same length as `record`.
    pub purse_record: Vec<i16>,
    /// 0364: the price of grain once per decade, 100 a fair year. Reporting only: not hashed.
    pub grain_record: Vec<u16>,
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
    /// Older names, oldest first. Use `rename_settlement`.
    pub former_names: Vec<String>,
    /// Everyone who held it, oldest first. Kept up to date on its own.
    pub holders: Vec<Holder>,
    /// Population of its region once per decade, newest last.
    pub record: Vec<u32>,
    /// Importance and id of events that happened here.
    pub notable: Vec<(u8, u32)>,
}

/// One independent random stream per system.
/// How many tribes a world starts with unless the watcher asks for another number.
pub const FIRST_TRIBES: u8 = 34;

/// 1090, 1091, 1093: multipliers set when the world is made. All 1 by default, which leaves the
/// history exactly as it was before the sliders existed.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Tuning {
    pub disasters: f64,
    pub plagues: f64,
    pub discovery: f64,
    /// 1087: how many tribes the world starts with.
    pub tribes: u8,
}

impl Default for Tuning {
    fn default() -> Tuning {
        Tuning {
            disasters: 1.0,
            plagues: 1.0,
            discovery: 1.0,
            tribes: FIRST_TRIBES,
        }
    }
}

impl Tuning {
    pub fn from_settings(settings: &crate::contract::WorldSettings) -> Tuning {
        Tuning {
            disasters: settings.disasters.unwrap_or(1.0),
            plagues: settings.plagues.unwrap_or(1.0),
            discovery: settings.discovery.unwrap_or(1.0),
            tribes: settings.tribes.unwrap_or(FIRST_TRIBES),
        }
    }
}

pub struct Dice {
    pub climate: Rng,
    pub tribes: Rng,
    pub realms: Rng,
    pub diplomacy: Rng,
    pub war: Rng,
    pub unrest: Rng,
    pub learning: Rng,
    pub faith: Rng,
    pub politics: Rng,
    pub economy: Rng,
    pub voyages: Rng,
    pub works: Rng,
    pub disasters: Rng,
    pub folk: Rng,
    pub blocs: Rng,
    pub space: Rng,
    pub resources: Rng,
    pub paths: Rng,
    pub dynasty: Rng,
    pub memory: Rng,
    pub genius: Rng,
    pub warfare: Rng,
    pub minds: Rng,
    pub campaigns: Rng,
    pub livelihood: Rng,
    pub nomads: Rng,
    pub envoys: Rng,
    pub landscape: Rng,
    pub customs: Rng,
    pub exiles: Rng,
    pub fires: Rng,
}

pub struct History {
    pub seed: u32,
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
    /// 0360: open routes ending at each settlement, counted once a year before growth.
    pub route_hubs: Vec<u8>,
    /// 0090: droughts that were written down: their center, the year they should end and the event.
    pub droughts_logged: Vec<(u16, i32, u32)>,
    /// 0172: realms whose people have more children than usual, until the year given, after a
    /// long war or a drought ends.
    pub booms: BTreeMap<u16, i32>,
    /// 1090, 1091, 1093: the world-making sliders for disasters, plagues and discovery.
    pub tuning: Tuning,
    /// Damage from war, 0 to 1.
    pub ruin: Vec<f64>,
    /// Land of fallen realms that its heirs cannot hold for long: the heir and the year it is lost.
    pub loose: BTreeMap<u16, (u16, i32)>,
    /// Living settlement in each region, or 0.
    pub settled: Vec<u16>,
    /// Main faith, set by faith.rs.
    pub faith_of: Vec<u16>,
    /// Main people, set by folk.rs.
    pub folk_of: Vec<u16>,
    /// Bits from `contract::land_state`. Use `set_state`.
    pub state: Vec<u8>,
    /// 0 for wilderness to 255 for a modern city. Set by economy.rs.
    pub development: Vec<u8>,
    /// What all systems together do to this year's food. See effects.rs.
    pub food: Vec<f64>,

    // Indexed by id. Slot 0 is a placeholder that ended before history began.
    pub civs: Vec<Civ>,
    pub settlements: Vec<Settlement>,
    /// Living civs and tribes, in id order. Kept in step with `civs`, whose `ended` is
    /// hashed, so it is not hashed on its own.
    pub alive: Vec<u16>,
    /// Relations between pairs, lower id first.
    pub pacts: BTreeMap<(u16, u16), Pact>,
    /// How many civs know each named discovery.
    pub discoveries: Vec<u16>,
    pub event_count: u32,
    /// The latest event of some kind for a civ, pair or region, so later events can name
    /// their cause. Keys are a `trace` slot and an id.
    pub traces: BTreeMap<(u8, u32), (u32, i32)>,
    /// Indexed by civ id. See effects.rs.
    pub effects: Vec<Effect>,
    /// Highest age any civ has ever reached.
    pub furthest: u8,

    // Shared records, indexed by id. Slot 0 is a placeholder.
    pub persons: Vec<Person>,
    /// Ids of living persons, in id order. Kept in step with `persons`, whose `died_year`
    /// is hashed, so it is not hashed on its own.
    pub living: Vec<u32>,
    /// Ids last words still has to read, in id order: `living` at the last reading,
    /// plus anyone who ended too late to be read then. Derived state, so it is not
    /// hashed.
    pub(crate) living_seen: Vec<u32>,
    /// How many persons were recorded when last words were last read. Derived
    /// state, so it is not hashed.
    pub(crate) persons_seen: usize,
    pub sites: Vec<Site>,
    pub climate: contract::Climate,
    pub weather: crate::climate::Weather,

    // One per system, in its own file.
    pub faith: crate::faith::FaithState,
    pub politics: crate::politics::PoliticsState,
    pub dynasty: crate::dynasty::DynastyState,
    pub economy: crate::economy::EconomyState,
    pub routes: crate::routes::RouteState,
    pub voyages: crate::voyages::VoyageState,
    pub works: crate::works::WorkState,
    pub memory: crate::memory::MemoryState,
    pub disasters: crate::disasters::DisasterState,
    pub folk: crate::folk::FolkState,
    pub genius: crate::genius::GeniusState,
    pub minds: crate::minds::MindsState,
    pub livelihood: crate::livelihood::LivelihoodState,
    pub blocs: crate::blocs::BlocState,
    pub warfare: crate::warfare::WarfareState,
    pub campaigns: crate::campaigns::CampaignState,
    pub nomads: crate::nomads::NomadState,
    pub envoys: crate::envoys::EnvoyState,
    pub landscape: crate::landscape::LandscapeState,
    pub customs: crate::customs::CustomsState,
    pub exiles: crate::exiles::ExileState,
    pub space: crate::space::SpaceState,
    /// None as long as nobody plays god.
    pub gods: Option<Box<crate::gods::Gods>>,

    // Reporting only. Never read by the simulation and not part of the hash.
    /// The story layer, see story.rs.
    pub story: crate::story::StoryState,
    pub(crate) events: Vec<HistoryEvent>,
    sent_civs: Vec<Option<contract::Civ>>,
    sent_settlements: Vec<Option<contract::Settlement>>,
    sent_faiths: Sent<contract::Faith>,
    sent_folks: Sent<contract::Folk>,
    sent_persons: Sent<Person>,
    sent_routes: Sent<contract::Route>,
    sent_sites: Sent<Site>,
    sent_blocs: Sent<contract::Bloc>,
    sent_projects: Option<Vec<contract::BuildProject>>,
    stats: Vec<Stat>,
    /// Named fights since the last `take_changes`, and how many there have been.
    pub battles_out: Vec<contract::Battle>,
    pub battle_count: u32,
    /// 0622: every attack this year as (attacker, defender, region, taken). Reporting only.
    pub fronts: Vec<(u16, u16, u16, bool)>,
    /// The id of each side's army in a running war, by (civ, enemy), and how many there have been.
    pub army_ids: BTreeMap<(u16, u16), u32>,
    pub army_count: u32,
    sent_armies: Option<Vec<contract::Army>>,
}

impl History {
    /// A history whose map and history seed are the same number.
    #[cfg(test)]
    pub fn new(seed: u32, world: World, namer: Namer) -> History {
        Self::with_map_seed(seed, seed, world, namer)
    }

    /// `seed` drives every choice and roll of the history. `map_seed` made the world, and also
    /// places the first tribes and herders, because the starting peoples belong to the map: the same map
    /// starts with the same peoples whatever its history seed. With both seeds the same, the
    /// tribes' dice simply run on, so one-seed worlds are exactly as before.
    #[cfg(test)]
    pub fn with_map_seed(seed: u32, map_seed: u32, world: World, namer: Namer) -> History {
        Self::with_tuning(seed, map_seed, world, namer, Tuning::default())
    }

    /// As `with_map_seed`, with the world-making sliders set before the first peoples are placed.
    pub fn with_tuning(
        seed: u32,
        map_seed: u32,
        world: World,
        namer: Namer,
        tuning: Tuning,
    ) -> History {
        let slots = world.regions.len();
        let mut history = History {
            seed,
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
                faith: Rng::new(seed, Stream::Faith),
                politics: Rng::new(seed, Stream::Politics),
                economy: Rng::new(seed, Stream::Economy),
                voyages: Rng::new(seed, Stream::Voyages),
                works: Rng::new(seed, Stream::Works),
                disasters: Rng::new(seed, Stream::Disasters),
                folk: Rng::new(seed, Stream::Folk),
                blocs: Rng::new(seed, Stream::Blocs),
                space: Rng::new(seed, Stream::Space),
                resources: Rng::new(seed, Stream::Resources),
                paths: Rng::new(seed, Stream::Paths),
                dynasty: Rng::new(seed, Stream::Dynasty),
                memory: Rng::new(seed, Stream::Memory),
                genius: Rng::new(seed, Stream::Genius),
                minds: Rng::new(seed, Stream::Minds),
                livelihood: Rng::new(seed, Stream::Livelihood),
                warfare: Rng::new(seed, Stream::Warfare),
                campaigns: Rng::new(seed, Stream::Campaigns),
                nomads: Rng::new(seed, Stream::Nomads),
                envoys: Rng::new(seed, Stream::Envoys),
                landscape: Rng::new(seed, Stream::Landscape),
                customs: Rng::new(seed, Stream::Customs),
                exiles: Rng::new(seed, Stream::Exiles),
                fires: Rng::new(seed, Stream::Fires),
            },
            owner: vec![0; slots],
            people: vec![0.0; slots],
            people_rounded: vec![0; slots],
            knowledge: vec![0.0; slots],
            drought: vec![0; slots],
            droughts_logged: Vec::new(),
            booms: BTreeMap::new(),
            tuning: Tuning::default(),
            route_hubs: Vec::new(),
            ruin: vec![0.0; slots],
            loose: BTreeMap::new(),
            settled: vec![0; slots],
            faith_of: vec![0; slots],
            folk_of: vec![0; slots],
            state: vec![0; slots],
            development: vec![0; slots],
            food: vec![1.0; slots],
            civs: vec![Civ::placeholder()],
            settlements: vec![Settlement {
                name: String::new(),
                civ: 0,
                region: 0,
                size: 0,
                founded: START_YEAR,
                ended: Some(START_YEAR),
                former_names: Vec::new(),
                holders: Vec::new(),
                record: Vec::new(),
                notable: Vec::new(),
            }],
            alive: Vec::new(),
            pacts: BTreeMap::new(),
            discoveries: vec![0; crate::learning::DISCOVERIES.len()],
            event_count: 0,
            traces: BTreeMap::new(),
            effects: Vec::new(),
            furthest: 0,
            persons: vec![nobody()],
            living: Vec::new(),
            living_seen: Vec::new(),
            persons_seen: 0,
            sites: vec![nowhere()],
            climate: contract::Climate::default(),
            weather: Default::default(),
            faith: Default::default(),
            politics: Default::default(),
            dynasty: Default::default(),
            economy: Default::default(),
            routes: Default::default(),
            voyages: Default::default(),
            works: Default::default(),
            memory: Default::default(),
            disasters: Default::default(),
            folk: Default::default(),
            genius: Default::default(),
            minds: Default::default(),
            livelihood: Default::default(),
            blocs: Default::default(),
            warfare: Default::default(),
            campaigns: Default::default(),
            nomads: Default::default(),
            envoys: Default::default(),
            landscape: Default::default(),
            customs: Default::default(),
            exiles: Default::default(),
            space: Default::default(),
            gods: None,
            story: Default::default(),
            events: Vec::new(),
            sent_civs: Vec::new(),
            sent_settlements: Vec::new(),
            sent_faiths: Sent::default(),
            sent_folks: Sent::default(),
            sent_persons: Sent::default(),
            sent_routes: Sent::default(),
            sent_sites: Sent::default(),
            sent_blocs: Sent::default(),
            sent_projects: None,
            stats: Vec::new(),
            battles_out: Vec::new(),
            battle_count: 0,
            fronts: Vec::new(),
            army_ids: BTreeMap::new(),
            army_count: 0,
            sent_armies: None,
        };
        // Slot 0 of `persons` is a placeholder and is never read for last words.
        history.persons_seen = history.persons.len();
        history.tuning = tuning;
        if map_seed == seed {
            history.first_people();
            history.begin_nomads();
        } else {
            let tribes =
                std::mem::replace(&mut history.dice.tribes, Rng::new(map_seed, Stream::Tribes));
            let nomads =
                std::mem::replace(&mut history.dice.nomads, Rng::new(map_seed, Stream::Nomads));
            history.first_people();
            history.begin_nomads();
            history.dice.tribes = tribes;
            history.dice.nomads = nomads;
        }
        history.begin_folk();
        history.begin_climate();
        history.begin_faith();
        history.begin_economy();
        history.begin_politics();
        history.begin_dynasty();
        history.begin_routes();
        history.begin_voyages();
        history.begin_works();
        history.begin_memory();
        history.begin_disasters();
        history.begin_genius();
        history.begin_blocs();
        history.begin_warfare();
        history.begin_campaigns();
        history.begin_envoys();
        history.begin_space();
        history.begin_livelihood();
        history.begin_landscape();
        history.count_totals();
        history.keep_customs();
        history.weigh_effects();
        history
    }

    /// Advances exactly one year.
    pub fn tick(&mut self) {
        self.year += 1;
        // The land.
        self.change_climate();
        self.strike();
        self.shape_the_land();
        self.count_route_hubs();
        self.grow_population();
        // Peoples and realms.
        self.live_as_tribes();
        self.grow_realms();
        self.ride_the_steppe();
        self.sail_out();
        self.drift_folks();
        self.spread_faiths();
        // What they know and make.
        self.spread_knowledge();
        self.raise_great_people();
        self.work_and_trade();
        self.keep_routes();
        self.build_works();
        self.earn_a_living();
        self.reach_for_space();
        // Power.
        self.make_plans();
        self.deal_with_neighbors();
        self.send_envoys();
        self.bind_blocs();
        self.arm_realms();
        self.march_campaigns();
        self.fight_wars();
        self.face_unrest();
        // Before government, so a realm restored by a returning heir gets one this year.
        self.follow_exiles();
        // After wars and collapses, so a realm born this year has a government and a ruler.
        self.govern();
        self.follow_dynasties();
        self.mend_space_sites();
        self.prune_blocs();
        self.free_orphans();
        self.watch_over();
        // Looking back.
        self.remember();
        self.grow_old();
        self.count_totals();
        self.keep_customs();
        self.weigh_effects();
        // Reporting only: reads the year and tells it as a story.
        self.tell_story();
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
        // 0364: the price of grain from how many mouths the land must feed against what it can feed.
        let mut grain: BTreeMap<u16, (f64, f64)> = BTreeMap::new();
        if decade {
            for region in 1..self.owner.len() {
                let owner = self.owner[region];
                if owner != 0 {
                    let entry = grain.entry(owner).or_default();
                    entry.0 += self.people[region];
                    entry.1 += self.capacity(region as u16);
                }
            }
        }
        for &id in &self.alive {
            let civ = &mut self.civs[id as usize];
            if civ.stage == stage::TRIBE {
                civ.population = self.people[civ.home as usize];
            }
            if decade {
                if civ.record.len() == 61 {
                    civ.record.remove(0);
                    civ.weary_record.remove(0);
                    civ.purse_record.remove(0);
                }
                if civ.grain_record.len() == 61 {
                    civ.grain_record.remove(0);
                }
                let (mouths, food) = grain.get(&id).copied().unwrap_or((0.0, 0.0));
                civ.grain_record.push(grain_price(mouths, food));
                civ.record.push(civ.population as u32);
                let weary = (civ.weariness * 100.0).round().clamp(0.0, 100.0) as u8;
                civ.weary_record.push(weary);
                let purse = (civ.treasury * 10.0).round().clamp(-32_000.0, 32_000.0) as i16;
                civ.purse_record.push(purse);
            }
            self.furthest = self.furthest.max(self.civs[id as usize].age);
        }
        for settlement in self.settlements.iter_mut().skip(1) {
            if settlement.ended.is_some() {
                continue;
            }
            if settlement.holders.last().map(|last| last.civ) != Some(settlement.civ) {
                settlement.holders.push(Holder {
                    civ: settlement.civ,
                    since_year: self.year,
                });
            }
            if decade {
                if settlement.record.len() == 61 {
                    settlement.record.remove(0);
                }
                let people = self.people[settlement.region as usize];
                settlement
                    .record
                    .push((people * townsfolk_share(settlement.size)) as u32);
            }
        }
        if decade {
            self.take_stock();
        }
    }

    /// One line of world statistics per decade.
    fn take_stock(&mut self) {
        let plague_dead = std::mem::take(&mut self.disasters.decade_dead) as u32;
        let realms = self.realms();
        let wealth = |pick: fn(f64, f64) -> f64| {
            let each = realms.iter().map(|&id| self.civ(id).wealth);
            each.reduce(pick).unwrap_or(0.0) as u16
        };
        let total: f64 = self.people.iter().sum();
        self.stats.push(Stat {
            year: self.year,
            population: total as u32,
            civs: realms.len() as u16,
            settlements: self
                .settlements
                .iter()
                .filter(|s| s.ended.is_none())
                .count() as u16,
            wars: self
                .pacts
                .values()
                .filter(|p| p.status == status::WAR)
                .count() as u16,
            richest: wealth(f64::max),
            poorest: wealth(f64::min),
            temperature: self.climate.temperature,
            furthest_age: self.furthest,
            plague_dead,
            lagging_age: realms
                .iter()
                .map(|&id| self.civ(id).age)
                .min()
                .unwrap_or(self.furthest),
        });
    }

    // ---- Shared helpers ----

    /// How many realms the world has room for.
    pub fn most_civs(&self) -> usize {
        MOST_CIVS[usize::from(self.furthest >= age::SAIL)]
    }

    /// Turns one `contract::land_state` bit of a region on or off.
    pub fn set_state(&mut self, region: u16, bit: u8, on: bool) {
        let state = &mut self.state[region as usize];
        *state = if on { *state | bit } else { *state & !bit };
    }

    pub fn has_state(&self, region: u16, bit: u8) -> bool {
        self.state[region as usize] & bit != 0
    }

    /// Gives a settlement a new name and remembers the old one.
    pub fn rename_settlement(&mut self, id: u16, name: String) {
        let settlement = &mut self.settlements[id as usize];
        let old = std::mem::replace(&mut settlement.name, name);
        settlement.former_names.push(old);
    }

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
            former_names: Vec::new(),
            holders: Vec::new(),
            record: Vec::new(),
            notable: Vec::new(),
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
        // Anything close enough to matter is within four steps over land.
        // `near` keeps the order regions were reached in; `seen` is the same set kept
        // sorted, so the membership test costs a binary search instead of a scan.
        let mut near = vec![region];
        let mut seen = vec![region];
        let mut start = 0;
        for _ in 0..4 {
            let end = near.len();
            for index in start..end {
                for &n in &self.world.regions[near[index] as usize].neighbors {
                    if let Err(at) = seen.binary_search(&n) {
                        seen.insert(at, n);
                        near.push(n);
                    }
                }
            }
            start = end;
        }
        near.iter().all(|&other| {
            let spot = &self.world.regions[other as usize];
            let (dx, dy) = (
                across(f64::from(x), f64::from(spot.x)) as i32,
                i32::from(spot.y) - y,
            );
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
            across(f64::from(a.x), f64::from(b.x)),
            f64::from(a.y) - f64::from(b.y),
        );
        (dx * dx + dy * dy).sqrt()
    }

    pub fn region_name(&self, region: u16) -> &str {
        &self.world.regions[region as usize].name
    }

    // Event texts stay within 120 characters. Most callers fit their wording, but a
    // very long realm or town name can still push a line past the limit.
    fn clamp_event_text(text: String) -> String {
        if text.chars().count() <= 120 {
            return text;
        }
        let chars: Vec<char> = text.chars().collect();
        let mut cut = 119;
        while cut > 0 && !chars[cut - 1].is_whitespace() {
            cut -= 1;
        }
        let mut out: String = chars[..cut].iter().collect();
        if !out.matches('*').count().is_multiple_of(2)
            && let Some(pos) = out.rfind('*')
        {
            out.truncate(pos);
        }
        let out = out.trim_end_matches(|c: char| c.is_whitespace() || matches!(c, ',' | ';' | ':'));
        format!("{out}.")
    }

    /// Writes an event. Wrap names in asterisks to show them in bold.
    pub fn log(&mut self, kind: u8, civs: &[u16], region: u16, major: bool, text: String) -> u32 {
        let text = Self::clamp_event_text(text);
        debug_assert!(
            !text.contains("**") && !text.contains("  "),
            "missing name: {text}"
        );
        self.event_count += 1;
        let id = self.event_count;
        for &civ in civs {
            note(
                &mut self.civs[civ as usize].notable,
                u8::from(major),
                id,
                40,
            );
        }
        let here = self.settled[region as usize];
        if region != 0 && here != 0 {
            let notable = &mut self.settlements[here as usize].notable;
            note(notable, u8::from(major), id, 12);
        }
        self.events.push(HistoryEvent {
            id,
            year: self.year,
            kind,
            civs: civs.iter().copied().take(4).collect(),
            region,
            major,
            epoch: false,
            text,
            cause: 0,
            why: String::new(),
            importance: crate::story::first_importance(kind, major),
        });
        id
    }

    /// Writes an event that says why it happened and which earlier event led to it.
    /// `cause` is 0 when no earlier event is known. `why` is a few plain words: at most 60
    /// characters, starts lower case, no full stop.
    #[allow(clippy::too_many_arguments)]
    pub fn log_why(
        &mut self,
        kind: u8,
        civs: &[u16],
        region: u16,
        major: bool,
        text: String,
        cause: u32,
        why: &str,
    ) -> u32 {
        let id = self.log(kind, civs, region, major, text);
        self.set_why(id, cause, why);
        id
    }

    /// Adds a cause and a why to the event with this id, and to no other. Call it with the
    /// id `log` returned, so an event written in between cannot take the explanation.
    pub fn set_why(&mut self, id: u32, cause: u32, why: &str) {
        debug_assert!(why.chars().count() <= 60, "why too long: {why}");
        debug_assert!(
            why.chars().next().is_none_or(|c| !c.is_uppercase()) && !why.ends_with('.'),
            "bad why: {why}"
        );
        let event = self.events.iter_mut().rev().find(|event| event.id == id);
        debug_assert!(event.is_some(), "no event {id} to explain");
        if let Some(event) = event {
            event.cause = cause;
            event.why = why.to_owned();
        }
    }

    /// The older form, kept for code from the build branch: adds a cause and a why to the newest
    /// event. Prefer `set_why` with the id `log` returned.
    pub fn set_last_why(&mut self, cause: u32, why: &str) {
        debug_assert!(why.chars().count() <= 60, "why too long: {why}");
        debug_assert!(
            why.chars().next().is_none_or(|c| !c.is_uppercase()) && !why.ends_with('.'),
            "bad why: {why}"
        );
        if let Some(event) = self.events.last_mut() {
            event.cause = cause;
            event.why = why.to_owned();
        }
    }

    /// Remembers an event as the latest of its kind for a key.
    pub fn trace_set(&mut self, slot: u8, key: u32, event: u32) {
        self.traces.insert((slot, key), (event, self.year));
    }

    /// The latest event remembered under a slot and key, or 0 when there is none or it is
    /// more than `years` old.
    pub fn trace_of(&self, slot: u8, key: u32, years: i32) -> u32 {
        match self.traces.get(&(slot, key)) {
            Some(&(event, year)) if self.year - year <= years => event,
            _ => 0,
        }
    }

    /// This year's events so far: id, type, civs, region and text.
    pub fn news_of_year(&self) -> Vec<(u32, u8, Vec<u16>, u16, String)> {
        let news = self.events.iter().rev().take_while(|e| e.year == self.year);
        let mut news: Vec<_> = news
            .map(|e| (e.id, e.kind, e.civs.clone(), e.region, e.text.clone()))
            .collect();
        news.reverse();
        news
    }

    /// Marks an event from this year as a turning point for the whole world.
    /// Keep these rare: a handful per age.
    pub fn mark_epoch(&mut self, event: u32) {
        if let Some(event) = self.events.iter_mut().rev().find(|e| e.id == event) {
            event.major = true;
            event.epoch = true;
        }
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
                government: civ.government,
                flag: civ.flag,
                ruler: civ.ruler,
                faith: civ.faith,
                folk: civ.folk,
                path: civ.path,
                overlord: civ.overlord,
                wealth: steady(sent.as_ref().map(|old| old.wealth.into()), civ.wealth) as u16,
                golden: civ.golden_until > self.year,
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
                former_names: settlement.former_names.clone(),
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
            faiths: self.sent_faiths.news(&self.faith.faiths),
            folks: self.sent_folks.news(&self.folk.folks),
            persons: self.sent_persons.news(&self.persons),
            routes: self.sent_routes.news(&self.routes.routes),
            sites: self.sent_sites.news(&self.sites),
            blocs: self.sent_blocs.news(&self.blocs.blocs),
            stats: std::mem::take(&mut self.stats),
            climate: self.climate.clone(),
            armies: {
                let now = self.armies_now();
                if self.sent_armies.as_ref() == Some(&now) {
                    None
                } else {
                    self.sent_armies = Some(now.clone());
                    Some(now)
                }
            },
            battles: std::mem::take(&mut self.battles_out),
            story: self.story.take(),
            projects: {
                let now = self.projects_now();
                if self.sent_projects.as_ref() == Some(&now) {
                    None
                } else {
                    self.sent_projects = Some(now.clone());
                    Some(now)
                }
            },
        }
    }

    pub fn city_detail(&self, id: u16) -> Option<contract::CityDetail> {
        let settlement = self.settlements.get(id as usize).filter(|_| id != 0)?;
        let region = settlement.region;
        let land = &self.world.regions[region as usize];
        Some(contract::CityDetail {
            id,
            population_history: settlement.record.clone(),
            owners: settlement.holders.clone(),
            events: settlement.notable.iter().map(|n| n.1).collect(),
            river: land.river,
            coast: land.coast,
            biome: land.biome,
            faith: self.faith_of[region as usize],
            folk: self.folk_of[region as usize],
            goods: self.goods_of(region),
            roles: self.roles_of(id),
        })
    }

    /// 0587: a court of three for the realm's ruler: a chancellor, the general who leads its
    /// armies (or a marshal) and a high priest where it has a faith. 0539: a tribe has a council of
    /// three elders instead. The names come from the
    /// realm's culture and stay the same for one reign. Reporting only.
    fn court_of(&self, id: u16) -> Vec<String> {
        let civ = self.civ(id);
        if civ.ended.is_some() {
            return Vec::new();
        }
        let seed = (crate::story::mix(&[u64::from(self.seed), u64::from(id), u64::from(civ.ruler)])
            & 0xffff_ffff) as u32;
        let mut namer =
            crate::names::Namer::new(crate::rng::Rng::new(seed, crate::rng::Stream::Names));
        // 0539: a tribe is led by a council of three elders, named the same way.
        if civ.stage == stage::TRIBE {
            return (0..3)
                .map(|_| format!("Elder {}", namer.person(civ.culture)))
                .collect();
        }
        if civ.ruler == 0 {
            return Vec::new();
        }
        let mut court = vec![format!("Chancellor {}", namer.person(civ.culture))];
        let general = self.general_of(id);
        match self.persons.get(general as usize).filter(|_| general != 0) {
            Some(person) => court.push(format!("General {}", person.name)),
            None => court.push(format!("Marshal {}", namer.person(civ.culture))),
        }
        if civ.faith != 0 {
            court.push(format!("High Priest {}", namer.person(civ.culture)));
        }
        court
    }

    /// 0238: what a living town is known for, from its state now. For the city panel.
    fn roles_of(&self, id: u16) -> Vec<String> {
        let town = &self.settlements[id as usize];
        if town.ended.is_some() {
            return Vec::new();
        }
        let region = town.region;
        let land = &self.world.regions[region as usize];
        let mut roles = Vec::new();
        if town.civ != 0 && self.civ(town.civ).capital == id {
            roles.push("capital".to_owned());
        }
        let holy = self
            .faith
            .faiths
            .iter()
            .skip(1)
            .any(|f| f.holy_region == region && f.ended_year.is_none());
        if holy {
            roles.push("holy city".to_owned());
        }
        let border = land.neighbors.iter().any(|&n| {
            let owner = self.owner[n as usize];
            owner != 0 && owner != town.civ
        });
        if town.size >= size::WALLED_TOWN && border {
            roles.push("fortress".to_owned());
        }
        let open: Vec<&contract::Route> = self
            .routes
            .routes
            .iter()
            .skip(1)
            .filter(|r| r.closed_year.is_none() && (r.from == id || r.to == id))
            .collect();
        let traffic: u32 = open.iter().map(|r| u32::from(r.traffic)).sum();
        if open.len() >= 3 || traffic >= 8 {
            roles.push("trade city".to_owned());
        }
        if land.coast && open.iter().any(|r| r.kind == contract::route_kind::SEA) {
            roles.push("port".to_owned());
        }
        roles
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
            weariness_history: civ.weary_record.clone(),
            treasury_history: civ
                .purse_record
                .iter()
                .map(|&p| f64::from(p) / 10.0)
                .collect(),
            grain_price_history: civ.grain_record.clone(),
            inflation: (self.inflation_of(id) * 100.0).round() / 100.0,
            stability: (civ.stability.clamp(0.0, 1.0) * 100.0).round() / 100.0,
            settlement_count: settlements.len() as u32,
            walled_count: walled as u32,
            key_events: key,
            relations: self.relations_of(id),
            tellings: self.tellings_of(id),
            troubles: self.troubles_of(id),
            goods: self.goods_of(civ.home),
            exports: self.exports_of(id),
            imports: self.imports_of(id),
            court: self.court_of(id),
            plan: self.plan_text(id),
            life: self.life_of(id),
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
            &dice.faith,
            &dice.politics,
            &dice.economy,
            &dice.voyages,
            &dice.works,
            &dice.disasters,
            &dice.folk,
            &dice.blocs,
            &dice.space,
            &dice.resources,
            &dice.paths,
            &dice.dynasty,
            &dice.memory,
            &dice.genius,
            &dice.minds,
            &dice.warfare,
            &dice.campaigns,
            &dice.livelihood,
            &dice.nomads,
            &dice.envoys,
            &dice.landscape,
            &dice.customs,
            &dice.exiles,
            &dice.fires,
        ] {
            hasher.u128(rng.position());
        }
        hasher.bytes(&self.world.biome);
        hasher.bytes(&self.world.elevation);
        hasher.bytes(&self.world.flags);
        for &region in &self.world.cell_region {
            hasher.u16(region);
        }
        for &(center, end, event) in &self.droughts_logged {
            hasher.u16(center);
            hasher.i32(end);
            hasher.u32(event);
        }
        for (&civ, &until) in &self.booms {
            hasher.u16(civ);
            hasher.i32(until);
        }
        // Only sliders moved off their default enter the hash, so older hashes still hold.
        if self.tuning != Tuning::default() {
            hasher.f64(self.tuning.disasters);
            hasher.f64(self.tuning.plagues);
            hasher.f64(self.tuning.discovery);
            hasher.bytes(&[self.tuning.tribes]);
        }
        for region in 0..self.owner.len() {
            hasher.u16(self.owner[region]);
            hasher.f64(self.people[region]);
            hasher.f64(self.knowledge[region]);
            hasher.bytes(&[self.drought[region]]);
            hasher.f64(self.ruin[region]);
            hasher.u16(self.settled[region]);
            hasher.u16(self.faith_of[region]);
            hasher.u16(self.folk_of[region]);
            hasher.bytes(&[self.state[region], self.development[region]]);
            hasher.f64(self.food[region]);
        }
        hasher.u32(self.loose.len() as u32);
        for (&region, &(heir, year)) in &self.loose {
            hasher.u16(region);
            hasher.u16(heir);
            hasher.i32(year);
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
                civ.government,
                civ.flag,
                civ.path,
            ]);
            hasher.u32(civ.ruler);
            hasher.u16(civ.faith);
            hasher.u16(civ.folk);
            hasher.u16(civ.overlord);
            hasher.i32(civ.golden_until);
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
                civ.wealth,
                civ.treasury,
            ] {
                hasher.f64(value);
            }
            hasher.u32(civ.regions);
            hasher.u32(civ.record.len() as u32);
            for &count in &civ.record {
                hasher.u32(count);
            }
            hasher.bytes(&civ.weary_record);
            for &purse in &civ.purse_record {
                hasher.bytes(&purse.to_le_bytes());
            }
            hasher.u32(civ.notable.len() as u32);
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
            hasher.u32(settlement.former_names.len() as u32);
            for name in &settlement.former_names {
                hasher.str(name);
            }
            hasher.u32(settlement.holders.len() as u32);
            for holder in &settlement.holders {
                hasher.u16(holder.civ);
                hasher.i32(holder.since_year);
            }
        }
        hasher.u32(self.pacts.len() as u32);
        for (&(a, b), pact) in &self.pacts {
            hasher.u16(a);
            hasher.u16(b);
            pact.hash(hasher);
        }
        for &count in &self.discoveries {
            hasher.u16(count);
        }
        hasher.u32(self.event_count);
        hasher.u32(self.battle_count);
        hasher.u32(self.traces.len() as u32);
        for (&(slot, key), &(event, year)) in &self.traces {
            hasher.bytes(&[slot]);
            hasher.u32(key);
            hasher.u32(event);
            hasher.i32(year);
        }
        hasher.bytes(&[self.furthest]);
        hash_records(&self.persons, hasher);
        hash_records(&self.sites, hasher);
        hasher.f64(self.climate.temperature);
        hasher.f64(self.climate.warming);
        // The era has hysteresis of its own and drives nomads and the landscape.
        hasher.bytes(&[self.climate.era]);
        self.weather.hash(hasher);
        self.faith.hash(hasher);
        self.politics.hash(hasher);
        self.dynasty.hash(hasher);
        self.economy.hash(hasher);
        self.routes.hash(hasher);
        self.voyages.hash(hasher);
        self.works.hash(hasher);
        self.memory.hash(hasher);
        self.disasters.hash(hasher);
        self.folk.hash(hasher);
        self.genius.hash(hasher);
        self.minds.hash(hasher);
        self.livelihood.hash(hasher);
        self.blocs.hash(hasher);
        self.warfare.hash(hasher);
        self.campaigns.hash(hasher);
        self.nomads.hash(hasher);
        self.envoys.hash(hasher);
        self.landscape.hash(hasher);
        self.customs.hash(hasher);
        self.exiles.hash(hasher);
        self.space.hash(hasher);
        if let Some(gods) = &self.gods {
            gods.hash(hasher);
        }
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
            government: contract::government::CHIEFDOM,
            flag: 0,
            ruler: 0,
            faith: 0,
            folk: 0,
            path: contract::path::NONE,
            overlord: 0,
            wealth: 1.0,
            treasury: 0.0,
            golden_until: START_YEAR,
            record: Vec::new(),
            weary_record: Vec::new(),
            purse_record: Vec::new(),
            grain_record: Vec::new(),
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

/// Keeps the list short by dropping the oldest of the least important entries.
fn note(list: &mut Vec<(u8, u32)>, weight: u8, event: u32, most: usize) {
    list.push((weight, event));
    if list.len() > most {
        let least = list.iter().map(|n| n.0).min().unwrap_or(0);
        let first = list.iter().position(|n| n.0 == least).unwrap_or(0);
        list.remove(first);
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

/// 0364: the price of grain, 100 in a fair year: rising steeply as the people come near what the
/// land can feed, falling when there is plenty. 0 when there is nothing to measure.
pub(crate) fn grain_price(mouths: f64, food: f64) -> u16 {
    if mouths <= 0.0 || food <= 0.0 {
        return 0;
    }
    let need = mouths / food;
    (100.0 * (0.5 + need * need)).round().clamp(10.0, 999.0) as u16
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::worldgen::World;

    fn history(seed: u32) -> History {
        let mut namer = Namer::new(Rng::new(seed, Stream::Names));
        namer.world();
        let world = World::generate(&mut Rng::new(seed, Stream::Terrain), &mut namer);
        History::new(seed, world, namer)
    }

    fn hash(history: &History) -> String {
        let mut hasher = StateHasher::new();
        history.hash(&mut hasher);
        hasher.finish_hex()
    }

    /// The era keeps hysteresis of its own, so it must be hashed like the temperature.
    #[test]
    fn the_climate_era_is_hashed() {
        let mut history = history(42);
        let before = hash(&history);
        history.climate.era = history.climate.era.wrapping_add(1);
        assert_ne!(before, hash(&history), "the climate era must be hashed");
    }
}
