//! Data formats shared with the page. Holds only what `docs/contracts.md` says.

use serde::Serialize;

pub const CONTRACT_VERSION: u32 = 1;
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
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RegionInfo {
    pub id: u16,
    pub name: String,
    pub x: u16,
    pub y: u16,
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
    pub text: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CivDetail {
    pub id: u16,
    pub trend: &'static str,
    pub growth_per_decade: f64,
    pub population_history: Vec<u32>,
    pub settlement_count: u32,
    pub walled_count: u32,
    pub key_events: Vec<u32>,
    pub relations: Vec<Relation>,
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
}

pub mod age {
    pub const TRIBAL: u8 = 0;
    pub const ANCIENT: u8 = 1;
    pub const MEDIEVAL: u8 = 2;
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
}

pub mod status {
    pub const NEUTRAL: u8 = 0;
    pub const TRADE: u8 = 1;
    pub const ALLIED: u8 = 2;
    pub const RIVAL: u8 = 3;
    pub const WAR: u8 = 4;
}
