# Contracts

Status: **approved 2026-12-16**
Contract version: **1**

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
| 3 | Steppe | Discovery | | Empire | Walled town | Rival |
| 4 | Forest | Collapse | | | Castle | At war |
| 5 | Jungle | | | | | |
| 6 | Desert | | | | | |
| 7 | Tundra | | | | | |
| 8 | Snow | | | | | |
| 9 | Mountain | | | | | |

New codes go at the end. Existing codes never change meaning.

## WebAssembly interface

```rust
#[wasm_bindgen]
impl Sim {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Sim;          // generates the world

    pub fn contract_version() -> u32;
    pub fn year(&self) -> i32;
    pub fn tick(&mut self);                // advances exactly one year
    pub fn state_hash(&self) -> String;    // 16 hex digits

    pub fn world_json(&self) -> String;              // WorldInfo
    pub fn take_changes_json(&mut self) -> String;   // Changes
    pub fn civ_detail_json(&self, id: u16) -> String; // CivDetail, or "null"

    // Array views: pointer into WebAssembly memory. Lengths are below.
    pub fn biome_ptr(&self) -> *const u8;
    pub fn elevation_ptr(&self) -> *const u8;
    pub fn flags_ptr(&self) -> *const u8;
    pub fn cell_region_ptr(&self) -> *const u16;
    pub fn region_owner_ptr(&self) -> *const u16;
    pub fn region_population_ptr(&self) -> *const u32;
}
```

`take_changes_json` returns everything that changed since the last call, then clears that list. How often it is called must never affect the history or `state_hash`. The first call returns every live civ and settlement.

## Arrays

| Array | Type | Length | Changes |
|---|---|---|---|
| `biome` | u8 | 518,400 | never |
| `elevation` | u8, 0 to 255 | 518,400 | never |
| `flags` | u8: bit 0 river, bit 1 coast | 518,400 | never |
| `cellRegion` | u16 region id, 0 for water | 518,400 | never |
| `regionOwner` | u16 civ id, 0 for nobody | `regionCount + 1` | most ticks |
| `regionPopulation` | u32 | `regionCount + 1` | every tick |

Region arrays are indexed by region id, so slot 0 is always 0. The owner of a cell is `regionOwner[cellRegion[i]]`.

### How map data crosses

WebAssembly memory lives inside the worker, so the main thread cannot look into it directly. Sharing it would need a threaded WebAssembly build and special server headers, which is too much for version 1. Instead:

1. The worker makes typed array views into WebAssembly memory. This is the "views" part of hard rule 6.
2. At startup it copies the four cell arrays once, about 2.6 MB, and transfers them to the main thread.
3. After that it only copies the two region arrays, about 9 KB together. Cell arrays are never sent again.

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
  regions: RegionInfo[];      // in id order, starting at id 1
  labels: MapLabel[];
}

interface RegionInfo {
  id: number;
  name: string;
  x: number;                  // a land cell near the middle
  y: number;
}

interface MapLabel {
  text: string;
  kind: "sea" | "mountains" | "desert";
  x: number;                  // center of the label
  y: number;
  angle: number;              // degrees, clockwise
}

interface Changes {
  year: number;
  civs: Civ[];                // whole record for each civ that changed
  settlements: Settlement[];  // whole record for each one that changed
  events: HistoryEvent[];     // oldest first
}

interface Civ {
  id: number;
  name: string;
  stage: number;
  age: number;
  color: number;              // 1 to 12, or 0 for tribes
  emblem: number;             // 0 sun, 1 chevron, 2 crescent, 3 peak
  capital: number;            // settlement id, or 0
  population: number;
  foundedYear: number;
  endedYear: number | null;   // set once, when the civ dies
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
}

interface HistoryEvent {
  id: number;
  year: number;
  type: number;
  civs: number[];             // main civ first, at most 4
  region: number;             // 0 if it has no place
  major: boolean;             // shown in the ticker at high speed
  text: string;
}

interface CivDetail {
  id: number;
  trend: "rising" | "steady" | "falling";
  growthPerDecade: number;    // 0.021 means +2.1%
  populationHistory: number[]; // one value per 10 years, oldest first, at most 61
  settlementCount: number;
  walledCount: number;
  keyEvents: number[];        // event ids, oldest first, at most 6
  relations: Relation[];
}

interface Relation {
  civ: number;
  status: number;
  sinceYear: number;
  note: string;               // such as "Grain for bronze"
}
```

Event text is plain text of at most 120 characters. Names to show in bold are wrapped in asterisks: `*Sunmere* and *Ashkaru* signed a trade pact.` Names never contain an asterisk. The page must insert the text as text, never as HTML.

A tribe that still wanders has a camp, and the camp keeps its settlement id when it moves. Its `region`, `x` and `y` then change. When the tribe settles, the same record becomes a village with a new name. All other settlements stay where they are.

A tribe owns no land, so its settlement can stand in a region whose owner is 0.

Small population changes would mark every civ and settlement as changed each year. The core therefore reports a population change only when it moves more than 1% from the last reported value.

## Worker messages

Main thread to worker:

```ts
type ToWorker =
  | { kind: "init"; seed: number }
  | { kind: "setSpeed"; yearsPerSecond: 0 | 1 | 5 | 25 }
  | { kind: "step" }                        // one year, while paused
  | { kind: "getCiv"; requestId: number; id: number };
```

Worker to main thread:

```ts
type FromWorker =
  | { kind: "ready"; world: WorldInfo;
      biome: Uint8Array; elevation: Uint8Array;
      flags: Uint8Array; cellRegion: Uint16Array }
  | { kind: "frame"; changes: Changes;
      regionOwner: Uint16Array; regionPopulation: Uint32Array }
  | { kind: "civ"; requestId: number; detail: CivDetail | null }
  | { kind: "error"; message: string };
```

- After `ready`, the worker sends one `frame` for the starting state and stays paused.
- It sends at most 30 frames per second. A frame may cover several years, and then holds all their events.
- If ticks run late, the worker slows down. It never skips a year.
- The main thread keeps the full event list and the latest record of every civ and settlement, including dead ones.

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
