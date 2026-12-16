// Data formats shared with the Rust core. Holds only what docs/contracts.md says.

export const CONTRACT_VERSION = 1;

export interface WorldInfo {
  seed: number;
  name: string;
  width: 960;
  height: 540;
  startYear: number;
  regionCount: number;
  regions: RegionInfo[];
  labels: MapLabel[];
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
}

export interface HistoryEvent {
  id: number;
  year: number;
  type: number;
  civs: number[];
  region: number;
  major: boolean;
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
}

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
  | { kind: "getCiv"; requestId: number; id: number };

export type FromWorker =
  | {
      kind: "ready";
      world: WorldInfo;
      biome: Uint8Array;
      elevation: Uint8Array;
      flags: Uint8Array;
      cellRegion: Uint16Array;
    }
  | { kind: "frame"; changes: Changes; regionOwner: Uint16Array; regionPopulation: Uint32Array }
  | { kind: "civ"; requestId: number; detail: CivDetail | null }
  | { kind: "error"; message: string };
