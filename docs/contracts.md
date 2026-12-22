# Contracts

Status: **approved 2026-12-16**
Contract version: **7** (changed 2026-12-20: regions carry their fertility; a realm's detail carries its war weariness and treasury by decade and its stability; each decade's statistics carry the age furthest behind and the plague dead. Version 6, 2026-12-19: events carry an importance score; the story layer; ties of a person; the speed ladder; works under construction; a history seed; the tick scheduler)

These are the data formats between the Rust core and the TypeScript page. Only the orchestrator approves a change, and this file changes first. Raise the version whenever a format changes.

- Rust side: `core/src/contract.rs`
- TypeScript side: `web/src/contract.ts`

Both files hold only what is written here. The worker compares `contract_version()` with its own number at startup and stops with an error if they differ.

## Shared rules

- **Ids** are whole numbers from 1 to 65,535. Id 0 means "none". Civs, settlements, regions and events each have their own numbering. Ids are never reused.
- **Event ids** may go past 65,535. They are `u32`.
- **Years** are `i32` counted without a gap: 1 is 1 CE, 0 is 1 BCE, -1 is 2 BCE. To show a year `y` that is 0 or less, print `1 - y` and "BCE". The sim starts at -2999, which is 3,000 BCE.
- **Positions** are cell coordinates. `x` runs 0 to 959 from the left, `y` runs 0 to 539 from the top.
- **Cell index** is `y * width + x`.
- **JSON** field names are camelCase. A missing value is `null`, never left out.

## Number codes

| Code | Biome | Event type | Age | Stage | Settlement size | Relation |
|---|---|---|---|---|---|---|
| 0 | Ocean deep | War | Tribal | Tribe | Camp | Neutral |
| 1 | Ocean shallow | Founding | Ancient | Chiefdom | Village | Trade |
| 2 | Grassland | Diplomacy | Medieval | Kingdom | Town | Allied |
| 3 | Steppe | Discovery | Sail | Empire | Walled town | Rival |
| 4 | Forest | Collapse | Industrial | | Castle | At war |
| 5 | Jungle | Religion | Modern | | City | |
| 6 | Desert | Disaster | Information | | Factory city | |
| 7 | Tundra | Culture | Space | | Metropolis | |
| 8 | Snow | Economy | | | | |
| 9 | Mountain | Politics | | | | |
| 10 | | Exploration | | | | |

| Code | Government | Tech path | Faith kind | Person kind | Route kind | Bloc kind | Climate era |
|---|---|---|---|---|---|---|---|
| 0 | Chiefdom | None | Folk belief | Ruler | Caravan | Coalition | Mild |
| 1 | Monarchy | Ships | Organized religion | Conqueror | Sea | Alliance | Warm |
| 2 | Republic | Gunpowder | Sect | Prophet | Rail | Union | Cold |
| 3 | Empire | Crafts | Ideology | Inventor | Highway | Trade league | Ice age |
| 4 | Democracy | Learning | | Artist | Air | | Overheated |
| 5 | Dictatorship | Horses | | Thinker | | | |
| 6 | Theocracy | | | Explorer | | | |
| 7 | | | | Rebel | | | |

Site kinds: 0 ruin, 1 wonder, 2 temple, 3 wall, 4 canal, 5 dam, 6 volcano, 7 crater, 8 dig, 9 monument, 10 launch pad. In space, with `x` and `y` at 0: 11 satellite, 12 station, 13 moon base, 14 Mars colony, 15 colony ship.

Region state bits: 1 drought, 2 plague, 4 frozen, 8 flooded, 16 smog, 32 fallout, 64 revolt, 128 ash.

New codes go at the end. Existing codes never change meaning.

## WebAssembly interface

```rust
#[wasm_bindgen]
impl Sim {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Sim;          // generates the world with default settings
    pub fn with_settings(seed: u32, settings: &str) -> Sim; // WorldSettings as JSON

    pub fn contract_version() -> u32;
    pub fn year(&self) -> i32;
    pub fn tick(&mut self);                // advances exactly one year
    pub fn tick_twelfths(&self) -> u32;    // length of the next tick in twelfths of a year: 12 today
    pub fn state_hash(&self) -> String;    // 16 hex digits

    pub fn world_json(&self) -> String;              // WorldInfo
    pub fn take_changes_json(&mut self) -> String;   // Changes
    pub fn civ_detail_json(&self, id: u16) -> String; // CivDetail, or "null"
    pub fn city_detail_json(&self, id: u16) -> String; // CityDetail, or "null"
    pub fn person_ties_json(&self, id: u32) -> String; // PersonTies, or "null"
    pub fn region_goods_json(&self, region: u16) -> String; // 0160: string[], what a region yields, best first; goods nobody knows of yet are left out

    // Array views: pointer into WebAssembly memory. Lengths are below.
    pub fn biome_ptr(&self) -> *const u8;
    pub fn elevation_ptr(&self) -> *const u8;
    pub fn flags_ptr(&self) -> *const u8;
    pub fn cell_region_ptr(&self) -> *const u16;
    pub fn cell_plate_ptr(&self) -> *const u8;
    pub fn region_owner_ptr(&self) -> *const u16;
    pub fn region_population_ptr(&self) -> *const u32;
    pub fn region_faith_ptr(&self) -> *const u16;
    pub fn region_folk_ptr(&self) -> *const u16;
    pub fn region_state_ptr(&self) -> *const u8;
    pub fn region_development_ptr(&self) -> *const u8;
}
```

`with_settings` takes a `WorldSettings` record. Every field is optional, and a missing field takes its default. With all defaults the world is exactly the one `new(seed)` makes, so the golden run does not change. A saved game or shared timeline holds the seed and the settings, never the world itself.

```ts
interface WorldSettings {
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
  /** The seed of history, apart from the seed of the map. The map seed makes the land, rivers and
   * starting peoples (the first tribes and herders); this seed drives every choice and roll after
   * that, so the same map plays out another way. Names and terrain do not use it. Default in the
   * core: the map's seed. The page gives every new run a fresh one unless the address, a save or a
   * share code names one, and `WorldInfo.settings.history` reports it so saves can keep it. */
  history?: number;
  /** 1090: how often quakes, waves, swarms, cattle plagues and great fires strike, 0.25 to 3. Missing: 1. */
  disasters?: number;
  /** 1091: how deadly plagues are, 0.25 to 3. Missing: 1. */
  plagues?: number;
  /** 1093: how fast realms learn, 0.5 to 2. Missing: 1. Sliders left at 1 leave the history and `state_hash` exactly as without them. */
  discovery?: number;
  /** 1087: how many tribes the world starts with, 8 to 60. Missing: 34. */
  tribes?: number;
}
```

If the settings make a world that fails the core's own checks (too little land to live on, one region holding most of the land, no river), the core tries the next variation of the same seed and settings, up to 8 times, and uses the first world that passes. This is deterministic: the same seed and settings always end in the same world. `world_json` reports the settings that were used in `WorldInfo.settings`.

`take_changes_json` returns everything that changed since the last call, then clears that list. How often it is called must never affect the history or `state_hash`. The first call returns every live civ and settlement.

## Arrays

| Array | Type | Length | Changes |
|---|---|---|---|
| `biome` | u8 | 518,400 | never |
| `elevation` | u8, 0 to 255 | 518,400 | never |
| `flags` | u8: bit 0 river, bit 1 coast | 518,400 | never |
| `cellRegion` | u16 region id, 0 for water | 518,400 | never |
| `plate` | u8 plate id | 518,400 | never |
| `regionOwner` | u16 civ id, 0 for nobody | `regionCount + 1` | most ticks |
| `regionPopulation` | u32 | `regionCount + 1` | every tick |
| `regionFaith` | u16 faith id, 0 for none | `regionCount + 1` | some ticks |
| `regionFolk` | u16 folk id | `regionCount + 1` | some ticks |
| `regionState` | u8, bits listed above | `regionCount + 1` | some ticks |
| `regionDevelopment` | u8, 0 wilderness to 255 modern city | `regionCount + 1` | most ticks |

Region arrays are indexed by region id, so slot 0 is always 0. The owner of a cell is `regionOwner[cellRegion[i]]`.

### How map data crosses

WebAssembly memory lives inside the worker, so the main thread cannot look into it directly. Sharing it would need a threaded WebAssembly build and special server headers, which is too much for version 1. Instead:

1. The worker makes typed array views into WebAssembly memory. This is the "views" part of hard rule 6.
2. At startup it copies the five cell arrays once, about 3.1 MB, and transfers them to the main thread.
3. After that it only copies the six region arrays, about 18 KB together. Cell arrays are never sent again.

Views stop working when WebAssembly memory grows. Make a new view after any call into `Sim`, and never keep one.

## JSON records

```ts
interface WorldInfo {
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
  /** How many variations were tried before one passed the checks, 0 for the first. */
  retries: number;
}

/** A piece of the crust: its middle in cells, and the way it drifts as a unit arrow. */
interface Plate {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

interface RegionInfo {
  id: number;
  name: string;
  x: number;
  y: number;
  /** How many people a unit of this land can feed: soil, water and climate together. Never changes. */
  fertility: number;
}

interface MapLabel {
  text: string;
  kind: "sea" | "mountains" | "desert";
  x: number;
  y: number;
  angle: number;
}

interface Changes {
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
  /** Every army in the field, in full, in each year the list changes. Missing when it
   * did not change since the last call; an empty list when no army is in the field. */
  armies?: Army[];
  /** Battles fought since the last call. */
  battles: Battle[];
  /** The story layer. See "The story layer" below. */
  story: StoryChanges;
  /** Every work under construction, in full, in each year the list changes. Missing when unchanged. */
  projects?: BuildProject[];
}

/** A wonder, temple, wall, canal, dam or aqueduct being built. The page draws it growing
 * between its start and finish years. It may be dropped before it is done. */
interface BuildProject {
  kind: number;        // the site kind it becomes
  civ: number;
  region: number;
  name: string;
  startYear: number;
  finishYear: number;
  x: number;           // where the scaffolding stands, in cells
  y: number;
}

/** An army in the field. Ids are never reused. */
interface Army {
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
interface Battle {
  id: number;
  year: number;
  region: number;
  winner: number;
  loser: number;
  /** "The Battle of X", "The Siege of X" for a walled town, or "The Fall of X" for a capital.
   * Every town taken in war gets one; the story layer remembers generals who win them. */
  name: string;
  /** About how many died, both sides together. */
  fallen: number;
  /** The event that tells of it, or 0. */
  event: number;
}

interface Civ {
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

interface Settlement {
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

interface Faith {
  id: number;
  name: string;
  kind: number;
  parent: number;
  /** The culture it was born in, 0 to 17. */
  culture: number;
  /** 1 to 12, from the civ colors. */
  color: number;
  founder: number;
  holyRegion: number;
  creed: string;
  foundedYear: number;
  endedYear: number | null;
}

interface Folk {
  id: number;
  name: string;
  language: string;
  parent: number;
  /** 0 to 17, in the order of `TABLE` in core/src/names.rs. Names and buildings follow it. */
  culture: number;
  color: number;
  foundedYear: number;
  endedYear: number | null;
}

interface Person {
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

interface Route {
  id: number;
  kind: number;
  from: number;
  to: number;
  /** x, y, x, y and so on, in cells. The world is round: from 958 the next point can be 3. Always draw the short way. */
  points: number[];
  traffic: number;
  openedYear: number;
  closedYear: number | null;
}

interface Site {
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

interface Bloc {
  id: number;
  name: string;
  kind: number;
  members: number[];
  foundedYear: number;
  endedYear: number | null;
}

interface Stat {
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

interface Climate {
  temperature: number;
  era: number;
  warming: number;
}

interface HistoryEvent {
  id: number;
  year: number;
  type: number;
  civs: number[];
  region: number;
  major: boolean;
  /** A turning point for the whole world. */
  epoch: boolean;
  text: string;
  /** The id of the earlier event that led to this one. Missing when there is none. */
  cause?: number;
  /** Why it happened, in a few plain words ("a lost war", "three dry years"): at most
   * 60 characters, lower case start, no period. The core gives every event one (checked by
   * core/tests/causes.rs); stays optional in the type so old saves still read. */
  why?: string;
  /** 0 to 100: how much it matters to the story. Speed rules, alerts and the chronicle all
   * read this one score. Set at the end of the year it happened, from its type, the major and
   * epoch flags and the rank of the realms it names. Watch moments are 70 or more. */
  importance: number;
}

interface CivDetail {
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
  /** What it is up to, names in asterisks. Empty for tribes and the dead. */
  plan: string;
  /** How ordinary people live, worked out by the core from the realm's real state. */
  life: Livelihood;
}

/** Everyday life in a realm this year. Simulated, never guessed by the page. */
interface Livelihood {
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

interface Telling {
  event: number;
  text: string;
}

interface CityDetail {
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
```

Event text is plain text of at most 120 characters. Names to show in bold are wrapped in asterisks: `*Sunmere* and *Ashkaru* signed a trade pact.` Names never contain an asterisk. The page must insert the text as text, never as HTML.

A tribe that still wanders has a camp, and the camp keeps its settlement id when it moves. Its `region`, `x` and `y` then change. When the tribe settles, the same record becomes a village with a new name. All other settlements stay where they are, but may get a new name; the old one moves to `formerNames`.

A tribe owns no land, so its settlement can stand in a region whose owner is 0.

Small population changes would mark every civ and settlement as changed each year. The core therefore reports a population change only when it moves more than 1% from the last reported value.

## Worker messages

Main thread to worker:

```ts
type ToWorker =
  | { kind: "init"; seed: number;           // with `past`, runs to that year again first
      settings?: WorldSettings;             // missing: Sim::new(seed); else Sim::with_settings
      past?: { year: number; acts: PastAct[] } }
  | { kind: "setSpeed"; yearsPerSecond: 0 | 0.1 | 0.5 | 1 | 5 | 10 | 25 | 100 }
  | { kind: "step" }                        // one year, while paused
  | { kind: "drawn" }                       // the last frame is on screen
  | { kind: "getCiv"; requestId: number; id: number }
  | { kind: "getCity"; requestId: number; id: number }
  | { kind: "getTies"; requestId: number; id: number }       // PersonTies of a person
  | { kind: "act"; requestId: number; act: GodAct }
  | { kind: "quote"; requestId: number; act: GodAct }      // price and odds, changes nothing
  | { kind: "skip"; years: number; goal: "years" | "big" | "life" }
  | { kind: "stopSkip" }
  | { kind: "whatIf"; requestId: number; without: number }; // place in the list of acts
```

Worker to main thread:

```ts
type FromWorker =
  | { kind: "ready"; world: WorldInfo;
      biome: Uint8Array; elevation: Uint8Array;
      flags: Uint8Array; cellRegion: Uint16Array;
      plate: Uint8Array; setup: GodSetup }
  | { kind: "frame"; changes: Changes;
      lands: Lands;             // the six region arrays
      god: GodFrame | null;     // null until someone plays a god
      quiet: boolean;           // a saved game is loading: take it in, do not draw it
      skipping: boolean }
  | { kind: "civ"; requestId: number; detail: CivDetail | null }
  | { kind: "city"; requestId: number; detail: CityDetail | null }
  | { kind: "ties"; requestId: number; ties: PersonTies | null }
  | { kind: "acted"; requestId: number; outcome: Outcome; acts: PastAct[] }
  | { kind: "quote"; requestId: number; quote: Quote }
  | { kind: "skipped"; report: Report | null; reason: string }
  | { kind: "whatIf"; requestId: number; here: Flock | null; there: Flock | null }
  | { kind: "error"; message: string };
```

- After `ready`, the worker sends one `frame` for the starting state and stays paused.
- While the clock runs at 25 years per second or less, every frame holds exactly one year, at most 30 per second. At 100 years per second a frame holds up to four years, so the page still draws at most 30 frames a second. Tick length never changes with speed: one tick is one year.
- The worker waits for `drawn` before it runs the next year, so the map and the year always match. A slow page gets a slower clock. After 1.5 seconds without an answer the worker goes on by itself.
- A hidden page answers at once, so history goes on in the background.
- The main thread keeps the full event list and the latest record of every civ and settlement, including dead ones.

During a skip a frame may hold several years. The worker still waits for `drawn` after each one.

## The tick scheduler

`core/src/scheduler.rs` holds the era tick table: from which year a tick is how many twelfths of a year. Tick length depends only on the in-game date, never on the camera, the speed or the frame rate. Every row is 12 (one year) until shorter ticks are chosen on purpose; changing a row also means scaling every system's yearly odds, raising the contract version and rewriting the golden files.

## The story layer

Added in version 6. `core/src/story.rs` reads history at the end of every year and tells it. It is reporting only: the simulation never reads it, it draws no random numbers (variety comes from hashing the seed and the year), and it is not part of `state_hash`. The golden run's history and hash are the same with or without it. How often `take_changes_json` is called changes nothing in what it says.

```ts
interface StoryChanges {
  /** A few sentences about the new world. Only in the first call, null after that. */
  prologue: string | null;
  notes: StoryNote[];
  /** Arcs that began, changed or ended since the last call, in full. */
  arcs: Arc[];
  /** Tension now: realms on edge (`other` 0) and pairs of rivals, at most 8 pairs. The whole list each time. */
  tensions: Tension[];
  /** Chapters that closed since the last call: one every 100 years. */
  chapters: Chapter[];
  /** The people who matter most right now, at most 12. Null when unchanged. Ranked once a decade. */
  cast: CastEntry[] | null;
  /** Events that always slow playback: coronations, foundings of realms, declarations of war. */
  moments: number[];
}

/** A line the narrator adds beside the chronicle. Never an event: history does not know it. */
interface StoryNote {
  id: number;          // its own numbering, never reused
  year: number;
  kind: number;        // note kind, below
  civs: number[];
  region: number;
  persons: number[];
  event: number;       // the event it is about, or 0
  arc: number;         // the arc it belongs to, or 0
  importance: number;  // 0 to 100, the same scale as events
  text: string;        // names in asterisks, at most 280 characters
}

/** A story that runs over years. */
interface Arc {
  id: number;
  kind: number;        // arc kind, below
  title: string;       // names in asterisks, such as "The Fall of *Vaelor*"
  civs: number[];
  persons: number[];
  region: number;
  startYear: number;
  endYear: number | null;
  recap: string;
  events: number[];    // at most 8, oldest first
}

interface Tension {
  civ: number;
  other: number;       // the rival, or 0 for trouble inside the realm
  level: number;       // 0 to 1; from 0.6 the map shows a storm cloud and the chronicle an omen
  region: number;      // the capital, or the place both care about
  reasons: string[];   // plain words, worst first, at most 3
}

interface Chapter {
  index: number;       // 1 for the first hundred years
  startYear: number;
  endYear: number;
  title: string;       // from the biggest event, or the arc it belongs to
  era: string;         // from the state of the world, such as "The Age of the Three Crowns"
  summary: string[];   // three to six lines
  cast: CastEntry[];   // the five who mattered most in it
  picks: number[];     // three living people worth following next, from three realms
  biggest: number;     // event id, or 0
  arcs: number[];
}

interface CastEntry { person: number; civ: number; score: number; role: string }

interface PersonTies { person: number; family: Tie[]; allies: Tie[]; rivals: Tie[] }
interface Tie {
  person: number;
  civ: number;
  label: string;       // "parent", "allied ruler", "rival for life" and the like
  history: string;     // how the tie changed, such as "allied 1,203 CE, at war 1,240 CE"
}
```

| Code | Note kind | Arc kind |
|---|---|---|
| 0 | Omen | War |
| 1 | Obituary | Rise of a nobody |
| 2 | Prophecy | Fall |
| 3 | Prophecy fulfilled | Rebellion to empire |
| 4 | Legend | Feud |
| 5 | Feud | Reign |
| 6 | Turning point | Last stand |
| 7 | Arc | |

## The god game

Added in version 4 of the contract. `docs/god-mode.md` says how it plays. The record types are in `web/src/contract.ts` and the Rust side in `core/src/gods/view.rs`.

| Export | Gives |
|---|---|
| `act_json(kind, target, choice)` | `Outcome`. Changes the world, so it is only called between two years |
| `quote_json(kind, target, choice)` | `Quote`: price, odds and the reasons for them |
| `god_json()` | `GodView`, or `null` when nobody plays a god |
| `begin_round()` | Remembers how the people stand, for the next report |
| `report_json()` | `Report`: before and after since `begin_round` |
| `summary_json()` | `Flock`: a handful of numbers, to compare two histories |
| `god_setup_json()` | `GodSetup`: domains, gifts and flaws to choose from |
| `region_god_ptr()` | `u8` per region: the god most believe in. 0 none, 1 the player |
| `region_belief_ptr()` | `u8` per region: how strongly |

Rules:

- **A request, not an order.** The page sends an act, and the core decides whether it can be done, what it costs and what comes of it.
- **A saved game is the seeds and the list of acts** (the history seed is in its settings), each with its year. Loading plays the history again, so it only works with the same version of the core.
- **Numbers of acts, laws, gods and offers are part of saved games.** Add at the end. Never change or reuse one.
- **Nobody plays, nothing changes.** Until the first act the god systems draw no random numbers, and the golden run stays the same.
- Year 0 is a real year (1 BCE), so "no date" is `null`, never 0.

## Overreach strain

How big a realm can grow before it strains (0560). This is core logic, not part of the
interface, written down so the numbers stay in one place. Code: `core/src/realms.rs`
`governable()`, used by `claim_land` there and by stability and collapse in `core/src/unrest.rs`.

```text
base(k) = 9 + 30 * max(k - 0.3, 0)     when k < 1     (tribal and early ages)
        = 30 + 130 * (k - 1)           when 1 <= k < 3
        = 290 + 25 * (k - 3)           when k >= 3
room    = base(knowledge) * vigor * governs
strain  = max(regions / room - 1, 0)
```

- `knowledge` is the realm's knowledge; `vigor` is its lasting drive, around 1; `governs` is the
  product of this year's effects on how much land can be governed (`core/src/effects.rs`), held
  between 0.4 and 3. A skilled ruler and a steppe khanate raise it; some god acts move it.
- A realm stops claiming new land once `regions` reaches `1.25 * room`, or while its stability
  is under 0.35.
- Each year stability moves 7% of the way toward its aim, and the aim falls by `0.42 * strain`
  (beside war weariness, drought, foreign peoples and old age).
- When a realm breaks apart and holds more than `1.3 * room` regions, the chronicle gives the
  reason as "a realm too big for its rulers to govern".

## Determinism rules

These apply to everything in `core/`:

1. Random numbers come only from `rng.rs`, which wraps ChaCha8. Each system (terrain, names, population, war and so on) has its own stream, so adding a roll to one does not shift the others.
2. Never pick random numbers as `usize`. It is 32 bits in WebAssembly and 64 bits natively. Use `u32` or `u64`.
3. No `HashMap` or `HashSet` where order can matter. Use `Vec` or `BTreeMap`.
4. Basic float math and square roots are safe. For `sin`, `exp`, `pow` and similar, use the `libm` crate, because the standard versions can differ between platforms.
5. Break every tie explicitly, with the lowest id first.
6. Never read the clock, and use no threads.

`state_hash` is a 64-bit FNV-1a hash over the full simulation state, in id order, little-endian. Its input does not include the list of pending changes.

## Golden file

`core/tests/golden/seed42-500y.jsonl`: one `HistoryEvent` per line in the JSON format above, then one last line:

```json
{"year":-2499,"stateHash":"0123456789abcdef"}
```

`scripts/golden-run.sh` compares and fails on any difference. `scripts/golden-run.sh --update` rewrites the file. Use `--update` only when the change in history is intended, and say so in the job summary.

## Allowed core dependencies

`wasm-bindgen`, `rand_core`, `rand_chacha`, `serde`, `serde_json`, `libm`. Anything else needs the orchestrator's approval.
