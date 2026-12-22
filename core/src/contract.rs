//! Data formats shared with the page. Holds only what `docs/contracts.md` says.

use serde::{Deserialize, Serialize};

pub const CONTRACT_VERSION: u32 = 7;
pub const WIDTH: u32 = 960;
pub const HEIGHT: u32 = 540;
pub const CELLS: usize = (WIDTH * HEIGHT) as usize;
/// 3,000 BCE. Years have no gap: 0 is 1 BCE and 1 is 1 CE.
pub const START_YEAR: i32 = -2999;

pub mod biome {
    pub const OCEAN_DEEP: u8 = 0;
    pub const OCEAN_SHALLOW: u8 = 1;
    pub const GRASSLAND: u8 = 2;
    pub const STEPPE: u8 = 3;
    pub const FOREST: u8 = 4;
    pub const JUNGLE: u8 = 5;
    pub const DESERT: u8 = 6;
    pub const TUNDRA: u8 = 7;
    pub const SNOW: u8 = 8;
    pub const MOUNTAIN: u8 = 9;
    pub const COUNT: u8 = 10;
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorldInfo {
    pub seed: u32,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub start_year: i32,
    pub region_count: u16,
    pub regions: Vec<RegionInfo>,
    pub labels: Vec<MapLabel>,
    pub plates: Vec<crate::plates::Plate>,
    /// The settings this world was made with, defaults filled in.
    pub settings: WorldSettings,
    /// How many variations were tried before one passed the checks, 0 for the first.
    pub retries: u32,
}

/// What a watcher may choose before the run. Every field is optional and a missing one takes
/// the default, which is whatever the seed gives. Out of range numbers are pulled into range.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct WorldSettings {
    /// Share of the map that is land, 0.2 to 0.6.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub land: Option<f64>,
    /// Number of large landmasses, 1 to 8. Missing or 0: what the seed gives.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub continents: Option<u8>,
    /// Colder or warmer than the seed's climate, -1 to 1.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub temperature: Option<f64>,
    /// Drier or wetter, -1 to 1.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rain: Option<f64>,
    /// 0 for young land with sharp mountains, 1 for old land with low hills.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub age: Option<f64>,
    /// 1114: the seed of history, apart from the seed of the map. Missing: the map's seed, so
    /// the same map can play out another way.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub history: Option<u32>,
    /// 1090: how often quakes, waves, swarms, cattle plagues and great fires strike, 0.25 to 3.
    /// Missing: 1.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disasters: Option<f64>,
    /// 1091: how deadly plagues are, 0.25 to 3. Missing: 1.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plagues: Option<f64>,
    /// 1093: how fast realms learn, 0.5 to 2. Missing: 1.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub discovery: Option<f64>,
    /// 1087: how many tribes the world starts with, 8 to 60. Missing: 34.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tribes: Option<u8>,
}

impl WorldSettings {
    /// Reads the JSON of a `WorldSettings`. Anything unreadable, such as an empty string,
    /// means all defaults.
    pub fn parse(json: &str) -> WorldSettings {
        serde_json::from_str::<WorldSettings>(json)
            .unwrap_or_default()
            .clamped()
    }

    /// The same settings with every number inside its range.
    pub fn clamped(self) -> WorldSettings {
        let fit = |v: Option<f64>, low: f64, high: f64| {
            v.filter(|n| n.is_finite()).map(|n| n.clamp(low, high))
        };
        WorldSettings {
            land: fit(self.land, 0.2, 0.6),
            continents: self.continents.filter(|&n| n > 0).map(|n| n.min(8)),
            temperature: fit(self.temperature, -1.0, 1.0),
            rain: fit(self.rain, -1.0, 1.0),
            age: fit(self.age, 0.0, 1.0),
            history: self.history,
            disasters: fit(self.disasters, 0.25, 3.0),
            plagues: fit(self.plagues, 0.25, 3.0),
            discovery: fit(self.discovery, 0.5, 2.0),
            tribes: self.tribes.map(|n| n.clamp(8, 60)),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RegionInfo {
    pub id: u16,
    pub name: String,
    pub x: u16,
    pub y: u16,
    /// How many people a unit of this land can feed: soil, water and climate together. 0 at sea.
    pub fertility: f64,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum LabelKind {
    Sea,
    Mountains,
    Desert,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MapLabel {
    pub text: String,
    pub kind: LabelKind,
    pub x: u16,
    pub y: u16,
    pub angle: i16,
}

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Changes {
    pub year: i32,
    pub civs: Vec<Civ>,
    pub settlements: Vec<Settlement>,
    pub events: Vec<HistoryEvent>,
    pub faiths: Vec<Faith>,
    pub folks: Vec<Folk>,
    pub persons: Vec<Person>,
    pub routes: Vec<Route>,
    pub sites: Vec<Site>,
    pub blocs: Vec<Bloc>,
    pub stats: Vec<Stat>,
    pub climate: Climate,
    /// Every army in the field, in each year the list changes; left out when unchanged.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub armies: Option<Vec<Army>>,
    /// Battles fought since the last call.
    pub battles: Vec<Battle>,
    /// The story layer: what history means, told as chapters, arcs and omens.
    pub story: StoryChanges,
    /// Every work under construction, in full, in each year the list changes; left out when
    /// unchanged. The page draws it growing from `start_year` to `finish_year` (0006).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub projects: Option<Vec<BuildProject>>,
}

/// A wonder, temple, wall, canal, dam or aqueduct being built.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildProject {
    /// The `site_kind` it becomes when done.
    pub kind: u8,
    pub civ: u16,
    pub region: u16,
    pub name: String,
    pub start_year: i32,
    /// The year it is due to be done. It may be dropped before then.
    pub finish_year: i32,
    /// Where the scaffolding stands, in cells.
    pub x: u16,
    pub y: u16,
}

/// Everything the story layer wrote since the last call. Reporting only: none of it is read
/// by the simulation.
#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoryChanges {
    /// A few sentences about the new world. Only in the first call, null after that.
    pub prologue: Option<String>,
    pub notes: Vec<StoryNote>,
    /// Arcs that began, changed or ended since the last call, in full.
    pub arcs: Vec<Arc>,
    /// Tension now: realms on edge (`other` 0) and pairs of rivals. The whole list each time.
    pub tensions: Vec<Tension>,
    /// Chapters that closed since the last call.
    pub chapters: Vec<Chapter>,
    /// The people who matter most right now, most important first. Null when unchanged.
    pub cast: Option<Vec<CastEntry>>,
    /// Events that always slow playback: coronations, foundings of realms, declarations of war.
    pub moments: Vec<u32>,
}

/// A line the narrator adds beside the chronicle. Never an event: history does not know it.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StoryNote {
    pub id: u32,
    pub year: i32,
    /// `note_kind`.
    pub kind: u8,
    pub civs: Vec<u16>,
    pub region: u16,
    pub persons: Vec<u32>,
    /// The event it is about, or 0.
    pub event: u32,
    /// The arc it belongs to, or 0.
    pub arc: u32,
    pub importance: u8,
    /// Names in asterisks, like event text. At most 280 characters.
    pub text: String,
}

/// A story that runs over years: a war, a rise, a fall, a feud.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Arc {
    pub id: u32,
    /// `arc_kind`.
    pub kind: u8,
    pub title: String,
    pub civs: Vec<u16>,
    pub persons: Vec<u32>,
    pub region: u16,
    pub start_year: i32,
    pub end_year: Option<i32>,
    /// One or two sentences, names in asterisks. Grows as the arc goes on.
    pub recap: String,
    /// The events that make it up, at most 8, oldest first.
    pub events: Vec<u32>,
}

/// Trouble building before anything breaks.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tension {
    pub civ: u16,
    /// The rival, or 0 for trouble inside the realm.
    pub other: u16,
    /// 0 to 1. Above 0.6 the map shows a storm cloud.
    pub level: f32,
    /// Where the cloud goes: the capital, or the place both care about.
    pub region: u16,
    /// Plain words, worst first, at most 3.
    pub reasons: Vec<String>,
}

/// A hundred years told as a chapter.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Chapter {
    /// 1 for the first century.
    pub index: u32,
    pub start_year: i32,
    pub end_year: i32,
    /// From the biggest event, such as "The Fall of Vaelor".
    pub title: String,
    /// From the state of the world, such as "The Age of the Three Crowns".
    pub era: String,
    /// Three to six lines, names in asterisks.
    pub summary: Vec<String>,
    pub cast: Vec<CastEntry>,
    /// Three people worth following in the next chapter.
    pub picks: Vec<u32>,
    /// The event with the highest importance, or 0.
    pub biggest: u32,
    pub arcs: Vec<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CastEntry {
    pub person: u32,
    pub civ: u16,
    /// 0 to 100.
    pub score: u8,
    /// A few words, such as "ruler of *Vaelor*".
    pub role: String,
}

/// One person's ties, for the relationship strip. Asked for with `person_ties_json`.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PersonTies {
    pub person: u32,
    pub family: Vec<Tie>,
    pub allies: Vec<Tie>,
    pub rivals: Vec<Tie>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tie {
    pub person: u32,
    pub civ: u16,
    /// "father", "allied ruler", "rival ruler" and the like.
    pub label: String,
    /// How the tie changed, oldest first, such as "allied 1203, at war 1240". Empty when unknown.
    pub history: String,
}

pub mod note_kind {
    pub const OMEN: u8 = 0;
    pub const OBITUARY: u8 = 1;
    pub const PROPHECY: u8 = 2;
    pub const FULFILLED: u8 = 3;
    pub const LEGEND: u8 = 4;
    pub const FEUD: u8 = 5;
    pub const TURNING_POINT: u8 = 6;
    pub const ARC: u8 = 7;
}

pub mod arc_kind {
    pub const WAR: u8 = 0;
    pub const RISE: u8 = 1;
    pub const FALL: u8 = 2;
    pub const REBEL_TO_EMPIRE: u8 = 3;
    pub const FEUD: u8 = 4;
    pub const REIGN: u8 = 5;
    pub const LAST_STAND: u8 = 6;
}

/// An army in the field. Ids are never reused.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Army {
    pub id: u32,
    pub civ: u16,
    pub enemy: u16,
    pub region: u16,
    pub toward: u16,
    pub strength: f32,
    /// 0 foot, 1 riders, 2 siege train, 3 fleet, 4 modern columns, 5 air.
    pub kind: u8,
    pub general: u32,
    pub besieging: u16,
}

/// A battle fought this year.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Battle {
    pub id: u32,
    pub year: i32,
    pub region: u16,
    pub winner: u16,
    pub loser: u16,
    pub name: String,
    pub fallen: u32,
    pub event: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Civ {
    pub id: u16,
    pub name: String,
    pub stage: u8,
    pub age: u8,
    pub color: u8,
    pub emblem: u8,
    pub capital: u16,
    pub population: u32,
    pub founded_year: i32,
    pub ended_year: Option<i32>,
    pub government: u8,
    pub flag: u8,
    pub ruler: u32,
    pub faith: u16,
    pub folk: u16,
    pub path: u8,
    pub overlord: u16,
    pub wealth: u16,
    pub golden: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Settlement {
    pub id: u16,
    pub name: String,
    pub civ: u16,
    pub region: u16,
    pub x: u16,
    pub y: u16,
    pub size: u8,
    pub population: u32,
    pub founded_year: i32,
    pub ended_year: Option<i32>,
    pub former_names: Vec<String>,
}

/// A religion or a sect of one.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Faith {
    pub id: u16,
    pub name: String,
    pub kind: u8,
    pub parent: u16,
    /// The culture it grew up in, 0 to 17. Its temples are built in that manner.
    pub culture: u8,
    pub color: u8,
    pub founder: u32,
    pub holy_region: u16,
    pub creed: String,
    pub founded_year: i32,
    pub ended_year: Option<i32>,
}

/// A people who share a language and customs.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folk {
    pub id: u16,
    pub name: String,
    pub language: String,
    /// What they are like, 0 to 17: their names and their way of building.
    pub culture: u8,
    pub parent: u16,
    pub color: u8,
    pub founded_year: i32,
    pub ended_year: Option<i32>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Person {
    pub id: u32,
    pub name: String,
    /// Family name, or empty.
    pub house: String,
    pub kind: u8,
    pub civ: u16,
    pub region: u16,
    pub parent: u32,
    pub spouse: u32,
    /// What they are remembered for, such as "who crossed the Pale Ocean".
    pub note: String,
    pub born_year: i32,
    pub died_year: Option<i32>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Route {
    pub id: u16,
    pub kind: u8,
    /// Settlement ids.
    pub from: u16,
    pub to: u16,
    /// Cells along the way: x, y, x, y and so on.
    pub points: Vec<u16>,
    /// 1 to 5.
    pub traffic: u8,
    pub opened_year: i32,
    pub closed_year: Option<i32>,
}

/// Something that stands on the map (or above it) other than a settlement.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Site {
    pub id: u16,
    pub kind: u8,
    pub name: String,
    pub civ: u16,
    pub region: u16,
    pub x: u16,
    pub y: u16,
    /// Further cells for long sites such as walls and canals: x, y, x, y.
    pub points: Vec<u16>,
    pub built_year: i32,
    pub ended_year: Option<i32>,
}

/// Several civs bound together.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bloc {
    pub id: u16,
    pub name: String,
    pub kind: u8,
    pub members: Vec<u16>,
    pub founded_year: i32,
    pub ended_year: Option<i32>,
}

/// The whole world in numbers, once per decade.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stat {
    pub year: i32,
    pub population: u32,
    pub civs: u16,
    pub settlements: u16,
    /// Wars under way.
    pub wars: u16,
    /// Wealth per head of the richest and the poorest civ.
    pub richest: u16,
    pub poorest: u16,
    pub temperature: f64,
    pub furthest_age: u8,
    /// 0400: the age of the realm furthest behind. The gap to `furthest_age` is the world's
    /// technology gap.
    pub lagging_age: u8,
    /// 0774: people killed by sickness in the ten years up to this line.
    pub plague_dead: u32,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Climate {
    /// Degrees above or below the long average.
    pub temperature: f64,
    pub era: u8,
    /// Warming caused by industry, part of `temperature`.
    pub warming: f64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryEvent {
    pub id: u32,
    pub year: i32,
    #[serde(rename = "type")]
    pub kind: u8,
    pub civs: Vec<u16>,
    pub region: u16,
    pub major: bool,
    /// A turning point for the whole world. Always major too.
    pub epoch: bool,
    pub text: String,
    /// The earlier event that led to this one, 0 for none. Left out of the JSON when 0.
    #[serde(skip_serializing_if = "is_zero")]
    pub cause: u32,
    /// Why it happened, in a few plain words, such as "a lost war" or "three dry years".
    /// At most 60 characters, no period. Left out of the JSON when empty.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub why: String,
    /// 0 to 100: how much this event matters to the story. Speed rules, alerts and the
    /// chronicle all read this one score. Set by story.rs at the end of the year.
    pub importance: u8,
}

fn is_zero(n: &u32) -> bool {
    *n == 0
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CivDetail {
    pub id: u16,
    pub trend: &'static str,
    pub growth_per_decade: f64,
    pub population_history: Vec<u32>,
    /// 0675: war weariness once per decade, 0 to 100, the same length as `population_history`.
    pub weariness_history: Vec<u8>,
    /// 0354: the treasury once per decade, in years of the realm's income; below 0 is debt.
    pub treasury_history: Vec<f64>,
    /// 0364: the price of grain once per decade, 100 a fair year, the same length as `population_history`.
    pub grain_price_history: Vec<u16>,
    /// 0322: how much the coin has lost to debasement, 0 for honest money, about 0.6 just after one.
    pub inflation: f64,
    /// 0553: how firmly the realm holds together, 0 (falling apart) to 1 (steady).
    pub stability: f64,
    pub settlement_count: u32,
    pub walled_count: u32,
    pub key_events: Vec<u32>,
    pub relations: Vec<Relation>,
    /// How this civ itself tells some of its key events.
    pub tellings: Vec<Telling>,
    pub troubles: Vec<String>,
    pub goods: Vec<String>,
    /// 0346: goods its own lands yield, most common first, at most 5.
    pub exports: Vec<String>,
    /// 0346: goods its trade partners and allies yield that its own lands lack, at most 5.
    pub imports: Vec<String>,
    /// 0587: the ruler's court as titles and names, such as "Chancellor Aru", or for a tribe its
    /// council of elders (0539). Names only: they do nothing in the simulation. Empty for the dead.
    pub court: Vec<String>,
    /// What it is up to, such as "Wants the land of *Ithaan*". Empty for tribes and the dead.
    pub plan: String,
    /// How ordinary people live in the realm, worked out from its real state.
    pub life: Livelihood,
}

/// Everyday life in a realm this year.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Livelihood {
    /// Years a newborn can expect to live, this year.
    pub life_expectancy: u8,
    /// The same, one value per decade, the same length as `population_history`.
    pub life_history: Vec<u8>,
    /// Share of children who go to school, 0 to 1.
    pub schooling: f64,
    /// 0 none at all, 5 full equal rights.
    pub women_rights: u8,
    /// 0 none or ended, 1 debt bondage, 2 serfdom, 3 slavery is legal.
    pub bondage: u8,
    /// The year bondage ended here, or null if it never existed or still does.
    pub bondage_ended: Option<i32>,
    /// The year children were barred from factory work, or null.
    pub child_work_banned: Option<i32>,
    /// Usual working hours a week.
    pub work_hours: u8,
    /// The main food crop, such as "rice", or empty.
    pub staple: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Telling {
    pub event: u32,
    pub text: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CityDetail {
    pub id: u16,
    /// One value per 10 years, oldest first, at most 61.
    pub population_history: Vec<u32>,
    /// Who held it and since when, oldest first.
    pub owners: Vec<Holder>,
    pub events: Vec<u32>,
    pub river: bool,
    pub coast: bool,
    pub biome: u8,
    pub faith: u16,
    pub folk: u16,
    pub goods: Vec<String>,
    /// 0238: what the town is known for now: "capital", "holy city", "fortress", "trade city",
    /// "port". Empty for an ordinary town.
    pub roles: Vec<String>,
}

#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Holder {
    pub civ: u16,
    pub since_year: i32,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Relation {
    pub civ: u16,
    pub status: u8,
    pub since_year: i32,
    pub note: String,
}

pub mod event {
    pub const WAR: u8 = 0;
    pub const FOUNDING: u8 = 1;
    pub const DIPLOMACY: u8 = 2;
    pub const DISCOVERY: u8 = 3;
    pub const COLLAPSE: u8 = 4;
    pub const RELIGION: u8 = 5;
    pub const DISASTER: u8 = 6;
    pub const CULTURE: u8 = 7;
    pub const ECONOMY: u8 = 8;
    pub const POLITICS: u8 = 9;
    pub const EXPLORATION: u8 = 10;
}

pub mod age {
    pub const TRIBAL: u8 = 0;
    pub const ANCIENT: u8 = 1;
    pub const MEDIEVAL: u8 = 2;
    pub const SAIL: u8 = 3;
    pub const INDUSTRIAL: u8 = 4;
    pub const MODERN: u8 = 5;
    pub const INFORMATION: u8 = 6;
    pub const SPACE: u8 = 7;
    pub const COUNT: u8 = 8;
}

pub mod stage {
    pub const TRIBE: u8 = 0;
    pub const CHIEFDOM: u8 = 1;
    pub const KINGDOM: u8 = 2;
    pub const EMPIRE: u8 = 3;
}

pub mod size {
    pub const CAMP: u8 = 0;
    pub const VILLAGE: u8 = 1;
    pub const TOWN: u8 = 2;
    pub const WALLED_TOWN: u8 = 3;
    pub const CASTLE: u8 = 4;
    pub const CITY: u8 = 5;
    pub const FACTORY_CITY: u8 = 6;
    pub const METROPOLIS: u8 = 7;
}

pub mod government {
    pub const CHIEFDOM: u8 = 0;
    pub const MONARCHY: u8 = 1;
    pub const REPUBLIC: u8 = 2;
    pub const EMPIRE: u8 = 3;
    pub const DEMOCRACY: u8 = 4;
    pub const DICTATORSHIP: u8 = 5;
    pub const THEOCRACY: u8 = 6;
}

/// What a civ is best at.
pub mod path {
    pub const NONE: u8 = 0;
    pub const SHIPS: u8 = 1;
    pub const GUNPOWDER: u8 = 2;
    pub const CRAFTS: u8 = 3;
    pub const LEARNING: u8 = 4;
    pub const HORSES: u8 = 5;
}

pub mod faith_kind {
    pub const FOLK: u8 = 0;
    pub const ORGANIZED: u8 = 1;
    pub const SECT: u8 = 2;
    pub const IDEOLOGY: u8 = 3;
}

pub mod person_kind {
    pub const RULER: u8 = 0;
    pub const CONQUEROR: u8 = 1;
    pub const PROPHET: u8 = 2;
    pub const INVENTOR: u8 = 3;
    pub const ARTIST: u8 = 4;
    pub const THINKER: u8 = 5;
    pub const EXPLORER: u8 = 6;
    pub const REBEL: u8 = 7;
}

pub mod route_kind {
    pub const CARAVAN: u8 = 0;
    pub const SEA: u8 = 1;
    pub const RAIL: u8 = 2;
    pub const HIGHWAY: u8 = 3;
    pub const AIR: u8 = 4;
}

pub mod site_kind {
    pub const RUIN: u8 = 0;
    pub const WONDER: u8 = 1;
    pub const TEMPLE: u8 = 2;
    pub const WALL: u8 = 3;
    pub const CANAL: u8 = 4;
    pub const DAM: u8 = 5;
    pub const VOLCANO: u8 = 6;
    pub const CRATER: u8 = 7;
    pub const DIG: u8 = 8;
    pub const MONUMENT: u8 = 9;
    pub const LAUNCH_PAD: u8 = 10;
    /// The kinds from here on are in space: x and y are 0.
    pub const SATELLITE: u8 = 11;
    pub const STATION: u8 = 12;
    pub const MOON_BASE: u8 = 13;
    pub const MARS_COLONY: u8 = 14;
    pub const COLONY_SHIP: u8 = 15;
}

pub mod bloc_kind {
    pub const COALITION: u8 = 0;
    pub const ALLIANCE: u8 = 1;
    pub const UNION: u8 = 2;
    pub const TRADE_LEAGUE: u8 = 3;
}

pub mod climate_era {
    pub const MILD: u8 = 0;
    pub const WARM: u8 = 1;
    pub const COLD: u8 = 2;
    pub const ICE_AGE: u8 = 3;
    pub const OVERHEATED: u8 = 4;
}

/// Bits of `region_state`.
pub mod land_state {
    pub const DROUGHT: u8 = 1;
    pub const PLAGUE: u8 = 2;
    pub const FROZEN: u8 = 4;
    pub const FLOODED: u8 = 8;
    pub const SMOG: u8 = 16;
    pub const FALLOUT: u8 = 32;
    pub const REVOLT: u8 = 64;
    pub const ASH: u8 = 128;
}

pub mod status {
    pub const NEUTRAL: u8 = 0;
    pub const TRADE: u8 = 1;
    pub const ALLIED: u8 = 2;
    pub const RIVAL: u8 = 3;
    pub const WAR: u8 = 4;
}
