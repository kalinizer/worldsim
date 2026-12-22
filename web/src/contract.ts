// Data formats shared with the Rust core. Holds only what docs/contracts.md says.

export const CONTRACT_VERSION = 7;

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
  /** The settings this world was made with, defaults filled in. */
  settings: WorldSettings;
  /** How many variations were tried before one passed the core's checks, 0 for the first. */
  retries: number;
}

/** What a watcher may choose before a run. Every field is optional and a missing one takes the default. */
export interface WorldSettings {
  /** Share of the map that is land, 0.2 to 0.6. Default: what the seed gives. */
  land?: number;
  /** Number of large landmasses, 1 to 8. 0 or missing: what the seed gives. */
  continents?: number;
  /** Colder or warmer than the seed's climate, -1 to 1. Default 0. */
  temperature?: number;
  /** Drier or wetter, -1 to 1. Default 0. */
  rain?: number;
  /** How worn the land is, 0 (young, sharp mountains) to 1 (old, low hills). Default 0.5. */
  age?: number;
  /** 1114: the seed of history, apart from the map's. Missing: the map's own seed. */
  history?: number;
  /** 1090: how often quakes, waves, swarms, cattle plagues and great fires strike, 0.25 to 3. Default 1. */
  disasters?: number;
  /** 1091: how deadly plagues are, 0.25 to 3. Default 1. */
  plagues?: number;
  /** 1093: how fast realms learn, 0.5 to 2. Default 1. */
  discovery?: number;
  /** 1087: how many tribes the world starts with, 8 to 60. Default 34. */
  tribes?: number;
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
  /** How many people a unit of this land can feed: soil, water and climate together. Never changes. */
  fertility: number;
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
  /** Every army in the field, in each year the list changes. Missing when unchanged. */
  armies?: Army[];
  /** Battles fought since the last call. */
  battles: Battle[];
  /** The story layer: what history means, told as chapters, arcs and omens. */
  story: StoryChanges;
  /** Every work under construction, in each year the list changes. Missing when unchanged. */
  projects?: BuildProject[];
}

/** 0006: a wonder, temple, wall, canal, dam or aqueduct being built. */
export interface BuildProject {
  /** The site kind it becomes. */
  kind: number;
  civ: number;
  region: number;
  name: string;
  startYear: number;
  /** When it is due. It may be dropped before then. */
  finishYear: number;
  x: number;
  y: number;
}

/** Everything the story layer wrote since the last call. History never reads it. */
export interface StoryChanges {
  /** A few sentences about the new world. Only in the first frame, null after that. */
  prologue: string | null;
  notes: StoryNote[];
  /** Arcs that began, changed or ended since the last call, in full. */
  arcs: Arc[];
  /** Tension now: realms on edge (`other` 0) and pairs of rivals. The whole list each time. */
  tensions: Tension[];
  /** Chapters that closed since the last call. */
  chapters: Chapter[];
  /** The people who matter most right now, most important first. Null when unchanged. */
  cast: CastEntry[] | null;
  /** Events that always slow playback: coronations, foundings of realms, declarations of war. */
  moments: number[];
}

/** 0 omen, 1 obituary, 2 prophecy, 3 prophecy fulfilled, 4 legend, 5 feud, 6 turning point, 7 arc. */
export const NOTE_KIND = { omen: 0, obituary: 1, prophecy: 2, fulfilled: 3, legend: 4, feud: 5, turningPoint: 6, arc: 7 } as const;
/** 0 war, 1 rise, 2 fall, 3 rebellion to empire, 4 feud, 5 reign, 6 last stand. */
export const ARC_KIND = { war: 0, rise: 1, fall: 2, rebelToEmpire: 3, feud: 4, reign: 5, lastStand: 6 } as const;

/** A line the narrator adds beside the chronicle. Never an event. */
export interface StoryNote {
  id: number;
  year: number;
  kind: number;
  civs: number[];
  region: number;
  persons: number[];
  /** The event it is about, or 0. */
  event: number;
  /** The arc it belongs to, or 0. */
  arc: number;
  importance: number;
  /** Names in asterisks. At most 280 characters. */
  text: string;
}

export interface Arc {
  id: number;
  kind: number;
  title: string;
  civs: number[];
  persons: number[];
  region: number;
  startYear: number;
  endYear: number | null;
  recap: string;
  /** At most 8, oldest first. */
  events: number[];
}

export interface Tension {
  civ: number;
  /** The rival, or 0 for trouble inside the realm. */
  other: number;
  /** 0 to 1. From 0.6 the map shows a storm cloud. */
  level: number;
  region: number;
  reasons: string[];
}

export interface Chapter {
  /** 1 for the first century. */
  index: number;
  startYear: number;
  endYear: number;
  title: string;
  era: string;
  summary: string[];
  cast: CastEntry[];
  /** Three people worth following in the next chapter. */
  picks: number[];
  biggest: number;
  arcs: number[];
}

export interface CastEntry {
  person: number;
  civ: number;
  score: number;
  role: string;
}

export interface PersonTies {
  person: number;
  family: Tie[];
  allies: Tie[];
  rivals: Tie[];
}

export interface Tie {
  person: number;
  civ: number;
  label: string;
  /** How the tie changed, oldest first. Empty when unknown. */
  history: string;
}

/** An army in the field. Ids are never reused. */
export interface Army {
  id: number;
  civ: number;
  /** The realm it fights. */
  enemy: number;
  /** The region it stands in this year. */
  region: number;
  /** The region it marches on; the same as `region` while it holds or besieges. */
  toward: number;
  /** 0 to 1, against the largest army in the field this year. */
  strength: number;
  /** 0 foot, 1 riders, 2 siege train, 3 fleet, 4 modern columns, 5 air. */
  kind: number;
  /** The general's person id, or 0. */
  general: number;
  /** The settlement it besieges, or 0. */
  besieging: number;
}

/** A battle fought this year. */
export interface Battle {
  id: number;
  year: number;
  region: number;
  winner: number;
  loser: number;
  /** "The Battle of X", or empty for a small fight. */
  name: string;
  /** About how many died, both sides together. */
  fallen: number;
  /** The event that tells of it, or 0. */
  event: number;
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
  /** The age of the realm furthest behind. The gap to `furthestAge` is the world's technology gap. */
  laggingAge: number;
  /** People killed by sickness in the ten years up to this line. */
  plagueDead: number;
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
  /** The earlier event that led to this one. Missing when there is none. */
  cause?: number;
  /** Why it happened, in a few plain words, such as "a lost war". Missing when unknown. */
  why?: string;
  /** 0 to 100. Speed rules, alerts and the chronicle all read this one score. */
  importance: number;
}

export interface CivDetail {
  id: number;
  trend: "rising" | "steady" | "falling";
  growthPerDecade: number;
  populationHistory: number[];
  /** War weariness once per decade, 0 to 100, the same length as `populationHistory`. */
  wearinessHistory: number[];
  /** The treasury once per decade, in years of the realm's income; below 0 is debt. */
  treasuryHistory: number[];
  /** 0364: the price of grain once per decade, 100 a fair year, the same length as `populationHistory`. 0 where nothing was measured. */
  grainPriceHistory: number[];
  /** 0322: how much the coin has lost to debasement, 0 for honest money, about 0.6 just after one. */
  inflation: number;
  /** How firmly the realm holds together, 0 (falling apart) to 1 (steady). */
  stability: number;
  settlementCount: number;
  walledCount: number;
  keyEvents: number[];
  relations: Relation[];
  tellings: Telling[];
  troubles: string[];
  goods: string[];
  /** Goods its own lands yield, most common first, at most 5 (0346). */
  exports: string[];
  /** Goods its trade partners and allies yield that its lands lack, at most 5 (0346). */
  imports: string[];
  /** The ruler's court as titles and names, such as "Chancellor Aru" (0587), or a tribe's three elders (0539). Names only. */
  court: string[];
  /** What it is up to. Empty for tribes and the dead. */
  plan: string;
  /** How ordinary people live, worked out by the core from the realm's real state. */
  life: Livelihood;
}

/** Everyday life in a realm this year. Simulated, never guessed by the page. */
export interface Livelihood {
  /** Years a newborn can expect to live, this year. */
  lifeExpectancy: number;
  /** The same, one value per decade, the same length as `populationHistory`. */
  lifeHistory: number[];
  /** Share of children who go to school, 0 to 1. */
  schooling: number;
  /** 0 none at all, 5 full equal rights. */
  womenRights: number;
  /** 0 none or ended, 1 debt bondage, 2 serfdom, 3 slavery is legal. */
  bondage: number;
  /** The year bondage ended here, or null if it never existed or still does. */
  bondageEnded: number | null;
  /** The year children were barred from factory work, or null. */
  childWorkBanned: number | null;
  /** Usual working hours a week. */
  workHours: number;
  /** The main food crop, such as "rice", or empty. */
  staple: string;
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
  /** What the town is known for now: "capital", "holy city", "fortress", "trade city", "port" (0238). */
  roles: string[];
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

/** Years per second. 0.1 is the watch speed: one year every ten seconds. */
export type Speed = 0 | 0.1 | 0.5 | 1 | 5 | 10 | 25 | 100;
export const SPEEDS: readonly Speed[] = [0, 0.1, 0.5, 1, 5, 10, 25, 100];

// ---- The god game ----

/** One request of the player. The numbers are in `core/src/gods/acts.rs`. */
export interface GodAct {
  kind: number;
  target: number;
  choice: number;
}

/** An act that was done, with its year. A seed and a list of these are a whole saved game. */
export interface PastAct extends GodAct {
  year: number;
}

export interface Outcome {
  /** False when nothing happened and nothing was paid. */
  done: boolean;
  /** Whether it worked. */
  took: boolean;
  text: string;
}

export interface Quote {
  cost: number;
  /** 0 to 100, or null while the odds stay hidden. */
  odds: number | null;
  blocked: string;
  why: string[];
}

export type Aim = "own" | "realm" | "foreign" | "region" | "law" | "god" | "item";

export interface ActChoice {
  id: number;
  label: string;
  note: string;
}

export interface ActView {
  kind: number;
  name: string;
  group: string;
  aim: Aim;
  note: string;
  cost: number;
  blocked: string;
  choices: ActChoice[];
}

export interface Prayer extends Omit<GodAct, "kind"> {
  id: number;
  year: number;
  who: string;
  text: string;
  act: number;
  civ: number;
  region: number;
}

export interface LawView {
  id: number;
  year: number;
  first: string;
  now: string;
  /** Year and wording, oldest first. */
  readings: [number, string][];
  kept: number;
  keepers: number[];
  /** Year it split a people. */
  split: number | null;
}

export interface OtherGod {
  id: number;
  name: string;
  nature: string;
  note: string;
  civ: number;
  believers: number;
  feeling: string;
  pact: number;
  ended: number | null;
}

export interface Echo {
  year: number;
  event: number;
  text: string;
}

export interface Deed {
  id: number;
  year: number;
  god: number;
  act: number;
  civ: number;
  region: number;
  took: boolean;
  text: string;
  echoes: Echo[];
  /** Place in the list of the player's acts, or null when a servant did it. */
  nth: number | null;
}

export interface Offer {
  id: number;
  god: number;
  kind: number;
  text: string;
  cost: number;
  until: number;
}

export interface Chosen {
  born: number;
  civ: number;
  name: string;
  due: number;
  fate: string;
}

export interface Family {
  house: string;
  /** Its names come from here, whoever rules the land. */
  culture: number;
  region: number;
  civ: number;
  rank: number;
  line: { name: string; trade: string; born: number; note: string; place: string }[];
  ended: number | null;
}

export interface MortalLife {
  name: string;
  body: number;
  born: number;
  region: number;
  civ: number;
  notes: [number, string][];
}

export interface Ending {
  year: number;
  kind: string;
  title: string;
  text: string;
  lines: string[];
}

/** Everything the player's god knows. */
export interface GodView {
  year: number;
  since: number;
  name: string;
  /** Culture and the name it gives the god. */
  names: [number, string][];
  domain: string;
  gift: string;
  flaw: string;
  mode: number;
  civ: number;
  ended: number | null;
  favor: number;
  believers: number;
  fervor: number;
  spoiled: number;
  image: number;
  mood: string;
  /** Low end, high end, and -100 to 100 between them. */
  character: [string, string, number][];
  words: string[];
  acts: ActView[];
  prayers: Prayer[];
  prayerCosts: number[];
  laws: LawView[];
  gods: OtherGod[];
  deeds: Deed[];
  offers: Offer[];
  children: Chosen[];
  family: Family | null;
  life: MortalLife | null;
  /** Name, trade, born, died. */
  lives: [string, string, number, number][];
  /** Name, civ, until which year. */
  blessings: [string, number, number][];
  apostle: { name: string; born: number; civ: number } | null;
  manner: string;
  relics: { name: string; made: number; region: number; civ: number; weight: number; past: [number, string][] }[];
  usurper: { name: string; since: number; civ: number; power: number } | null;
  /** Year of the disaster, whether it hits the own people, whether they were warned. */
  omen: [number, boolean, boolean] | null;
  nextCouncil: number | null;
  trial: number | null;
  kindnesses: number;
  ending: Ending | null;
}

/** The player's people at one moment. */
export interface Flock {
  year: number;
  civ: number;
  name: string;
  people: number;
  land: number;
  towns: number;
  age: number;
  stage: number;
  believers: number;
  laws: number;
  /** Place among the realms by people, or 0. */
  rank: number;
  godRank: number;
}

export interface Report {
  before: Flock;
  after: Flock;
  flocks: number[];
  lines: string[];
  deeds: { id: number; year: number; name: string; took: boolean; text: string; echoes: Echo[]; told: string; nth: number | null }[];
  others: [number, string][];
  life: Echo[] | null;
}

export interface GodSetup {
  domains: { name: string; note: string }[];
  gifts: { name: string; note: string }[];
  flaws: { name: string; note: string }[];
}

/** What a frame says about the god game. */
export interface GodFrame {
  view: GodView;
  /** Per region: the god most believe in, 1 being the player, 0 for none. */
  leading: Uint8Array;
  /** Per region: how strongly, 0 to 255. */
  strength: Uint8Array;
}

/** "life" runs until the mortal life is over, "big" until something big happens. */
export type SkipGoal = "years" | "big" | "life";

export type ToWorker =
  /** With `past`, the world first runs to that year again with the same acts. */
  | { kind: "init"; seed: number; settings?: WorldSettings; past?: { year: number; acts: PastAct[] } }
  | { kind: "act"; requestId: number; act: GodAct }
  | { kind: "quote"; requestId: number; act: GodAct }
  /** Runs up to this many years at full speed, then sends "skipped". */
  | { kind: "skip"; years: number; goal: SkipGoal }
  | { kind: "stopSkip" }
  /** Plays the same history without one act and compares. `without` is its place in the list of acts. */
  | { kind: "whatIf"; requestId: number; without: number }
  | { kind: "setSpeed"; yearsPerSecond: Speed }
  | { kind: "step" }
  /** The last frame is on screen, so the next year may come. */
  | { kind: "drawn" }
  | { kind: "getCiv"; requestId: number; id: number }
  | { kind: "getTies"; requestId: number; id: number }
  | { kind: "getRegionGoods"; requestId: number; region: number }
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
      setup: GodSetup;
    }
  /** `quiet` frames come fast while a saved game loads. Take them in, but do not draw them. */
  | { kind: "frame"; changes: Changes; lands: Lands; god: GodFrame | null; quiet: boolean; skipping: boolean }
  /** `acts` is the whole list so far. */
  | { kind: "acted"; requestId: number; outcome: Outcome; acts: PastAct[] }
  | { kind: "quote"; requestId: number; quote: Quote }
  | { kind: "skipped"; report: Report | null; reason: string }
  | { kind: "whatIf"; requestId: number; here: Flock | null; there: Flock | null }
  | { kind: "civ"; requestId: number; detail: CivDetail | null }
  | { kind: "ties"; requestId: number; ties: PersonTies | null }
  | { kind: "regionGoods"; requestId: number; goods: string[] }
  | { kind: "city"; requestId: number; detail: CityDetail | null }
  | { kind: "error"; message: string };
