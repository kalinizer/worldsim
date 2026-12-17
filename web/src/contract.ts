// Data formats shared with the Rust core. Holds only what docs/contracts.md says.

export const CONTRACT_VERSION = 3;

export interface WorldInfo {
  seed: number;
  name: string;
  width: 960;
  height: 540;
  startYear: number;
  regionCount: number;
  regions: RegionInfo[];
  labels: MapLabel[];
  plates: Plate[];
}

/** A piece of the crust, with its middle and the way it drifts. */
export interface Plate {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export interface RegionInfo {
  id: number;
  name: string;
  x: number;
  y: number;
}

export interface MapLabel {
  text: string;
  kind: "sea" | "mountains" | "desert";
  x: number;
  y: number;
  angle: number;
}

export interface Changes {
  year: number;
  civs: Civ[];
  settlements: Settlement[];
  events: HistoryEvent[];
  faiths: Faith[];
  folks: Folk[];
  persons: Person[];
  routes: Route[];
  sites: Site[];
  blocs: Bloc[];
  /** One per decade. */
  stats: Stat[];
  climate: Climate;
}

export interface Civ {
  id: number;
  name: string;
  stage: number;
  age: number;
  color: number;
  emblem: number;
  capital: number;
  population: number;
  foundedYear: number;
  endedYear: number | null;
  government: number;
  /** Banner pattern, 0 to 5. */
  flag: number;
  /** Person id, or 0. */
  ruler: number;
  faith: number;
  folk: number;
  path: number;
  /** The civ it answers to, or 0. */
  overlord: number;
  wealth: number;
  golden: boolean;
}

export interface Settlement {
  id: number;
  name: string;
  civ: number;
  region: number;
  x: number;
  y: number;
  size: number;
  population: number;
  foundedYear: number;
  endedYear: number | null;
  /** Older names, oldest first. */
  formerNames: string[];
}

export interface Faith {
  id: number;
  name: string;
  kind: number;
  parent: number;
  /** 1 to 12, from the civ colors. */
  /** The culture it grew up in, 0 to 17. */
  culture: number;
  color: number;
  founder: number;
  holyRegion: number;
  creed: string;
  foundedYear: number;
  endedYear: number | null;
}

export interface Folk {
  id: number;
  name: string;
  language: string;
  /** 0 to 17, see `CULTURES` in map/deep/traditions.ts. */
  culture: number;
  parent: number;
  color: number;
  foundedYear: number;
  endedYear: number | null;
}

export interface Person {
  id: number;
  name: string;
  house: string;
  kind: number;
  civ: number;
  region: number;
  parent: number;
  spouse: number;
  note: string;
  bornYear: number;
  diedYear: number | null;
}

export interface Route {
  id: number;
  kind: number;
  from: number;
  to: number;
  /** x, y, x, y and so on, in cells. */
  points: number[];
  traffic: number;
  openedYear: number;
  closedYear: number | null;
}

export interface Site {
  id: number;
  kind: number;
  name: string;
  civ: number;
  region: number;
  x: number;
  y: number;
  points: number[];
  builtYear: number;
  endedYear: number | null;
}

export interface Bloc {
  id: number;
  name: string;
  kind: number;
  members: number[];
  foundedYear: number;
  endedYear: number | null;
}

export interface Stat {
  year: number;
  population: number;
  civs: number;
  settlements: number;
  wars: number;
  richest: number;
  poorest: number;
  temperature: number;
  furthestAge: number;
}

export interface Climate {
  temperature: number;
  era: number;
  warming: number;
}

export interface HistoryEvent {
  id: number;
  year: number;
  type: number;
  civs: number[];
  region: number;
  major: boolean;
  /** A turning point for the whole world. */
  epoch: boolean;
  text: string;
}

export interface CivDetail {
  id: number;
  trend: "rising" | "steady" | "falling";
  growthPerDecade: number;
  populationHistory: number[];
  settlementCount: number;
  walledCount: number;
  keyEvents: number[];
  relations: Relation[];
  tellings: Telling[];
  troubles: string[];
  goods: string[];
  /** What it is up to. Empty for tribes and the dead. */
  plan: string;
}

export interface Telling {
  event: number;
  text: string;
}

export interface CityDetail {
  id: number;
  populationHistory: number[];
  owners: { civ: number; sinceYear: number }[];
  events: number[];
  river: boolean;
  coast: boolean;
  biome: number;
  faith: number;
  folk: number;
  goods: string[];
}

/** Arrays with one value per region, indexed by region id. */
export interface Lands {
  owner: Uint16Array;
  population: Uint32Array;
  faith: Uint16Array;
  folk: Uint16Array;
  /** Bits from LAND. */
  state: Uint8Array;
  development: Uint8Array;
}

export const LAND = { drought: 1, plague: 2, frozen: 4, flooded: 8, smog: 16, fallout: 32, revolt: 64, ash: 128 } as const;
export const ROUTE = { caravan: 0, sea: 1, rail: 2, highway: 3, air: 4 } as const;
export const SITE = {
  ruin: 0, wonder: 1, temple: 2, wall: 3, canal: 4, dam: 5, volcano: 6, crater: 7, dig: 8, monument: 9, launchPad: 10,
  satellite: 11, station: 12, moonBase: 13, marsColony: 14, colonyShip: 15,
} as const;
export const AGE = { tribal: 0, ancient: 1, medieval: 2, sail: 3, industrial: 4, modern: 5, information: 6, space: 7 } as const;

export interface Relation {
  civ: number;
  status: number;
  sinceYear: number;
  note: string;
}

export type Speed = 0 | 1 | 5 | 25;

export type ToWorker =
  | { kind: "init"; seed: number }
  | { kind: "setSpeed"; yearsPerSecond: Speed }
  | { kind: "step" }
  /** The last frame is on screen, so the next year may come. */
  | { kind: "drawn" }
  | { kind: "getCiv"; requestId: number; id: number }
  | { kind: "getCity"; requestId: number; id: number };

export type FromWorker =
  | {
      kind: "ready";
      world: WorldInfo;
      biome: Uint8Array;
      elevation: Uint8Array;
      /** Plate id of every cell. */
      plate: Uint8Array;
      flags: Uint8Array;
      cellRegion: Uint16Array;
    }
  | { kind: "frame"; changes: Changes; lands: Lands }
  | { kind: "civ"; requestId: number; detail: CivDetail | null }
  | { kind: "city"; requestId: number; detail: CityDetail | null }
  | { kind: "error"; message: string };
