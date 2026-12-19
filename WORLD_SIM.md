# World history sim: the one file

Everything about the world sim in one place, consolidated 19 Dec 2026: the guiding goal, the vision, the rules, the pacing decision, the build instruction, every feature (existing and new, numbered), the design review, the player research and the research library. It merges VISION.md, CIV_IDEAS.md, FEATURES.md and the "World sim: what to improve next" review doc. Nothing from them was dropped; repeated material was merged once. CLAUDE.md stays as a short file that points here and repeats the hard rules.

**Coding agents: read Part 2 and Part 4 before anything else.**

## Contents

1. Guiding goal and the vision
2. Build instruction, confirmed core and the story-first group
3. Pacing: era-based ticks
4. Rules every agent follows (stack, commands, hard rules, art, workflow, licensing)
5. Build plan (folders, milestones, targets, risks)
6. UI (Figma mockup)
7. Every feature that was already in the docs
8. The full numbered feature list (1,312 ideas), with summary, conflicts and cheap-model jobs
9. Design review and open issues
10. Player research: what players love, ask for and hate
11. Research library: repos, papers and data
12. Open questions and what couldn't be verified
13. Related files

---

## Part 1. Guiding goal and the vision

### Guiding goal

> "i lowkey just want to see a world unfold like im reading a fantasy manga or smth" (you, 19 Dec 2026)

In plain words: watching a run should feel like reading a fantasy manga, following a few memorable people through big events, with tension that builds before it breaks. When two choices compete, pick the one that makes the world better to follow as a story.

### What it is

A game you watch, not play. You press start, and a generated world goes from wandering tribes to the space age on its own. Civilizations rise, fall and develop unevenly, the way real history did. A history log writes itself as it goes. You change the speed, zoom in, follow a city, and read the story as it unfolds.

It is its own thing, not a mod or an add-on. Inspired by WorldBox (watching a world live), Rise of Nations on Roblox (nations on a map), Crusader Kings 3 (dynasties, politics, stories) and Medieval Dynasty (the grounded, lived-in feel). Rooted in fantasy, sci-fi, alternate history and worldbuilding.

### The feeling it should give

- Watching a world grow like a terrarium of history.
- Cultures that feel distinct: some echo real ones, some are strange and new, all of them believable.
- History that feels earned, not scripted. When an empire falls, you can see why.
- Disparity like real life: some regions race ahead, others stay isolated, and contact between them changes everything.
- As real as possible, while still fictional.

### The full arc of ages

1. **Tribal:** bands wander, gather, hunt, and settle near good land.
2. **Ancient:** farming, first cities, writing, early kingdoms.
3. **Medieval:** feudal states, castles, religions spreading, trade routes.
4. **Age of sail:** ships cross oceans, new continents found and colonized.
5. **Industrial:** railways, fast-growing cities, smoke, coal and iron decide who leads.
6. **Modern:** world wars, alliances, nuclear scars, city lights at night.
7. **Information age:** ideas and revolutions spread almost instantly.
8. **Space age:** satellites, moon base, Mars colony, colony ships.

Each age adds at least one new thing you can see on the map. All eight ages are built in one full build (decided 19 Dec 2026); see Part 2.

### The core loop

1. A world is generated from a code: continents, rivers, mountains, climate.
2. Tribes appear, settle, grow into kingdoms and spread.
3. Pressures push them: scarcity, overreach, disease, rivals.
4. Wars, splits and collapses happen, and every big event goes into the history log.
5. You watch, change the speed, and read the story as it unfolds.

### The engine of history: four pressures

- **Scarcity:** famine, drought and running out of land push migration and war.
- **Overreach:** big empires get hard to run and break apart.
- **Memory:** betrayals, treaties and grudges are remembered for centuries and shape later choices.
- **Chronicle:** every big event is written down, so the world has a past you can read.

### Why civilizations develop unevenly (the disparity model)

Inspired by how real history worked (Jared Diamond's ideas plus Turchin's research). Treat these as tuning ideas, not settled science.

- **Uneven start:** regions with good crops and animals get farming first.
- **Map shape matters:** ideas spread easily within a climate band and slowly across deserts, jungles and mountains.
- **Isolation:** cut-off regions fall behind or develop their own way.
- **Contact shock:** an advanced civilization meeting an isolated one brings disease and conquest.
- **Resources:** coal, iron and oil decide who industrializes.
- **Catching up:** civilizations that trade with leaders copy technology faster.
- **Different tech paths:** one focuses on ships, another on gunpowder.
- **Military frontiers:** following Turchin, military technology spreading from steppe edges explains much of where real empires formed.
- **Internal decay:** population pressure, too many elites, empty treasury and lost legitimacy cause collapse from inside.

---

## Part 2. Build instruction, confirmed core and the story-first group

> **BUILD INSTRUCTION FOR EVERY AGENT: BUILD EVERY FEATURE IN THIS FILE, ALL AT ONCE, AS ONE FULL BUILD.**
> This is not a menu to pick from and not a trimmed MVP. Every row in Part 7 and Part 8 is in scope. Milestone and age tags (M0 to M6, L, A4 to A8) set the build order, never permission to skip a row.
> Only two kinds of row are not built: rows marked **CONFLICT**, until the rule they break has been changed on purpose, and the "Cut for now" list at the end of Part 7 (the VISION.md cuts; the CIV_IDEAS cautions next to it are built only in the form Part 2 gives them).

**How to build it all at once without breaking it.** Work in dependency order, one system at a time: engine and determinism first, then map, climate, ecology, population, settlements, civs, politics and war, pressures and collapse, culture and religion, chronicle, watching tools and UI, art and audio, then the later ages. Each system lands with its own tests, and `cargo test`, `npm test` and the golden run stay green after every job. Never merge a system that breaks one already built. Keep CLAUDE.md's job rules: one branch per job, stated files, stated contract, stated test.

**CLAUDE.md agrees with this file.** It repeats the scope, the era-based tick rule and the hard rules. Where a feature row disagrees with a hard rule in Part 4, the hard rule wins until it is changed on purpose.

**Confirmed core features (19 Dec 2026):** 0006 construction start and finish dates, 0007 era-based tick scheduler, 0008 era tick table, 0209 scaffolding sprite, 0267 building stage sprites, 1114 history seed separate from map seed, 1225 tuning dashboard, 1226 headless runner. These are marked CONFIRMED CORE in Part 8.

**Story layer first (19 Dec 2026).** Still one full build, but once the engine, the map and the first civs exist, build the story layer before widening any other system, so the world is enjoyable to watch early. The first build group (rows tagged STORY FIRST in Part 8):

- **Characters to follow:** 0567, 0568, 0569, 0577, 0581, 0585, 0574, 0575, 0588, 0705, 0595, 0597, 0878, 0881, 0612, 1301, 1302, 1310, 1311.
- **Chapters, not logs:** 0829, 0830, 0834, 0812, 0840, 0832, 0833, 0845, 0846, 0807, 0826, 0805, 0806, 0813, 0859, 1303, 1304, 1312.
- **Story-aware pacing** (playback speed only; tick length still depends only on the date): 0001, 0002, 0012, 0013, 0028, 0034, 0879, 0880, 1308, 1309.
- **Visible foreshadowing:** 0720, 0786, 0794, 0795, 0521, 0548, 0799, 1305, 1306, 1307.

---

## Part 3. Pacing: era-based ticks (decided 19 Dec 2026)

You asked for CK3-style pacing, where you watch things get built and the map keeps up with the years, and said a long run is fine. On 19 Dec you agreed to era-based ticks. Hard rule 2 (Part 4) now says this:

- **Tick length depends only on the in-game date.** Coarse steps through the tribal millennia, finer ticks as civilization speeds up, CK3-like detail (days or weeks) from the classical age on.
- **Never on the camera, the speed setting or the frame rate,** so the same seed still gives the same history.
- **The scheduler is built this way from day one** (0007) but starts with one fixed length, so moving to the era table (0008) is a config change, not a rewrite.
- **The map animates between ticks** (0005), and build projects, sieges and marches store a start date and a finish date (0006) so you see them progress.
- **Speed controls only change ticks per second.** The speed ladder (0001) and auto-slow on big events (0002) give a slow watch speed and a fast skip speed.
- **The old "1,000 years in about 5 minutes" target is gone.** The new target is a watch speed slow enough to see building, a top speed fast enough to skip quiet centuries, and a full run that is long but finishable.

Why not full CK3 daily ticks: daily ticks across 10,000 years is millions of ticks and many hours of mostly empty prehistory. Why not plain yearly ticks: too coarse in later ages to watch a campaign or a build unfold.

Still open: the exact tick length for each era. Set it once the headless runner (1226) can measure tick cost at each age. My doubt from before still stands: only a playtest will show whether animated build progress reads as real.

---

## Part 4. Rules every agent follows

### Stack

- `core/`: Rust simulation, compiled to WebAssembly with wasm-bindgen and wasm-pack. No browser code here.
- `web/`: TypeScript + Vite. PixiJS draws the map, plain HTML/CSS draws the UI panels.
- The core runs inside a Web Worker. The main thread only renders and handles input.
- Dev machine: CachyOS, 16 GB RAM, hard disk. Keep dependencies few and builds small.

Not allowed in this build: Bevy, any server, networking, extra game engines.

### Commands

```
# core
cargo test --manifest-path core/Cargo.toml
wasm-pack build core --target web --out-dir ../web/src/core-pkg

# web
cd web && npm install
npm run dev          # local dev server
npm test             # Vitest
npx playwright test  # end-to-end and screenshots

# determinism check
scripts/golden-run.sh   # seed 42, 500 years, must match saved events
```

Use the mold linker for Rust builds (set in `core/.cargo/config.toml`).

### Hard rules

1. **The core owns all state.** The browser reads world data and never changes it.
2. **Tick length depends only on the in-game date (era-based ticks).** Coarse steps through the tribal millennia, finer ticks as civilization speeds up, CK3-like detail (days or weeks) from the classical age on. Tick length never depends on the camera, the speed setting or the frame rate. The tick scheduler takes the date and returns the tick length from day one; it starts with one fixed length, so moving to era lengths is a config change. Speed controls only change ticks per second. The map animates between ticks.
3. **All randomness comes from `core/src/rng.rs`** (seeded ChaCha). No `rand::thread_rng`, no `Math.random`, no time-based seeds anywhere.
4. **Same seed, same history.** Any change that alters the golden run's output must say so in its summary and update the saved golden file on purpose, never by accident.
5. **Ids are never reused.** Dead civs and cities keep their ids forever.
6. **Map data crosses as typed array views** into WebAssembly memory. Don't copy whole arrays every frame.
7. **Events cross as a small list per tick**: date, type, civs involved, region, short text written by the core. Build projects, sieges and marches store a start date and a finish date, so the renderer can draw progress between ticks.
8. **Stay in your lane.** A job on `web/` never edits `core/`, and the other way round, unless the job says so.

### Art rules (pixel art)

- The map is pixel art: each map pixel gets a biome color, like a WorldBox-style world.
- Render with nearest-neighbor scaling and whole-number zoom only (1x, 2x, 4x, 8x). Never smooth or blur pixels.
- Use only colors from `docs/art-direction.md`. No new colors without updating that file.
- Sprites are 16x16 for settlements and 8x8 for small markers and units, drawn as color-index grids in code (`web/src/sprites/`), using the palette only.
- Settlement sprites grow by age and size: camp, village, town, walled town, castle.
- Civ colors show as a tinted overlay on owned pixels plus a solid border.
- No AI-generated images. Placeholder blocks are fine until a sprite exists.
- UI panels stay clean and modern over the pixel map, following the Figma file: dark see-through panels, brass accent, Instrument Sans for UI, EB Garamond for place names.

### How work is done

- The orchestrator splits each milestone into small jobs and reviews every change.
- Each job states: the files it may touch, the contract it follows, and the test that proves it's done.
- A job is done only when `cargo test`, `npm test` and the golden run all pass.
- One branch per job, small commits, clear messages. The orchestrator merges.
- If a contract seems wrong, stop and report it. Don't work around it.

### Licensing

- Code may be copied only from MIT, Apache-2.0, ISC, BSD or CC0 sources, with the credit notice kept in `THIRD_PARTY.md`.
- GPL projects (Freeciv, Veloren and others) are for ideas only. Never copy their code.
- Seshat and D-PLACE data are non-commercial only. Don't ship their data.
- Asset packs must be CC0, and only one pack at a time so the style stays consistent.

### Extra detail merged from VISION.md

- Randomness: one seeded generator (rand_chacha) owned by the core, with a separate stream per subsystem (climate, culture, war), so adding a feature doesn't reshuffle other results.
- Tests: cargo test for the core, Vitest for TypeScript, Playwright for screenshots and end-to-end runs.
- Golden run detail: seed 42 for 500 years must give the exact same event list every time, on any machine.
- Map data detail: terrain, owner and population per region are typed-array views into WebAssembly memory.
- Civ colors: a fixed set of 12.
- Art backup: one CC0 pixel pack at most. Pixel-art tools an agent could drive (for example an Aseprite MCP) are unverified; check before relying on one.
- Roles: an orchestrator (Opus) reads this file and the contracts, splits each milestone into small jobs, reviews every change and runs the milestone checks. Worker models (Sonnet, DeepSeek Flash or others) each get one job with exact files, contract and proving test. The hard rules, small jobs and golden run apply to whichever model writes the code.
- If a contract seems wrong: stop and report it. Don't work around it.

---

## Part 5. Build plan

The milestones below cover the engine and the first three ages. They are the build order, not the scope: once M6 passes, the build carries on through the later ages and every feature in Part 8, in dependency order, with the same rule that every job ends green.

The plan the orchestrator (Opus) hands out to Sonnet subagents. It fixes the stack, structure, contracts and order of work.

The contracts between Rust and TypeScript are the hard rules in Part 4; any change goes through the orchestrator and is written into docs/contracts.md first.

### 2. Folder layout

```
world-sim/
  CLAUDE.md            rules every agent reads first
  WORLD_SIM.md         this file (everything)
  THIRD_PARTY.md       every borrowed piece, source and license
  docs/
    build-plan.md      Part 3 of this file
    contracts.md       the data formats below, kept exact
    art-direction.md   palette and sprite rules (Part 4)
  core/                Rust crate, no browser code
    .cargo/config.toml mold linker
    src/
      lib.rs           wasm-bindgen exports only
      world.rs         world state and tick loop
      mapgen.rs        terrain, rivers, climate
      civ.rs           settlements, civs, growth, splits
      pressure.rs      scarcity, overreach, disease
      events.rs        history log entries
      rng.rs           the only random source
    tests/
  web/
    src/
      worker.ts        loads the core, runs ticks
      bridge.ts        reads data out of the core
      render/          map, borders, cities, sprites
      sprites/         sprites as color-index grids
      ui/              speed controls, history log, info panels
    tests/
  scripts/
    golden-run.sh      runs a fixed seed and compares the result
```
### 4. Milestones

Each ends with checks an agent can run without a person. The next one doesn't start until these pass.

**M0: Skeleton**
- Rust crate compiles to WebAssembly, the worker loads it, a blank page shows a tick counter going up.
- Check: Playwright opens the page and sees the counter pass 10.

**M1: The world**
- Generated continent from a seed: Voronoi regions, height, coasts, rivers, climate bands.
- Check: same seed gives an identical map hash. Screenshots of 5 seeds look like plausible land, reviewed once by you.

**M2: First people**
- Tribes spawn in good land, grow, settle and spread to neighboring regions.
- Check: after 200 years, population is above zero and at least 3 settlements exist on every test seed.

**M3: Civilizations**
- Settlements join into civs with borders, capitals and names.
- Civs expand, fight over borders and split when too big.
- Check: across 10 seeds over 1,000 years, at least one civ forms, one war happens and one split happens.

**M4: Pressure and collapse**
- Scarcity, overreach and plague drive famines, wars and collapses.
- Uneven development: better land and easier routes give earlier farming and growth.
- Check: at least one civ collapses on most seeds, and the richest civ is clearly ahead of the poorest by year 800.

**M5: History log and ages**
- Every big event written to the log in plain sentences with its year.
- Tribal, ancient and medieval ages, each with one visible change on the map.
- Check: golden run of seed 42 matches its saved event list exactly.

**M6: Watching tools**
- Pause, slow, fast and very fast speeds.
- Click a civ or city for its story so far.
- Check: steady frame rate at the fastest speed with 200 regions.
### 6. Targets on the PC

- 200 to 500 map regions to start.
- A watch speed slow enough to see things get built, CK3-style, and a top speed fast enough to skip quiet centuries. A full run is long but finishable; exact numbers get set once the era tick table exists.
- Smooth map at 60 frames per second while the simulation runs.

### 7. Risks

- **Subagents drift:** contracts and the golden run catch it; the orchestrator rejects changes that break them.
- **Rust slows agents down:** keep core functions small and well tested so compile errors stay local.
- **Hard disk build times:** mold linker, one small crate, few dependencies.
- **Not fun to watch:** M4 is the real test. If watching isn't interesting by then, tune pressures before adding anything.
- **Scope:** everything is in scope (decided 19 Dec 2026), which is the biggest risk in this plan. Build in dependency order, one system at a time, and never merge a system that breaks one already built.
- **Wrong randomness:** Rust's StdRng and SmallRng aren't portable across versions. Use ChaCha only, never sample usize directly (Wasm is 32-bit), keep NaN out of saved state.

---

## Part 6. UI (Figma mockup)

File: "World Sim UI Mockup", https://www.figma.com/design/ItkxTHhyzftgGPKrG9VsPc (file key ItkxTHhyzftgGPKrG9VsPc).

- **Screens:** style sheet with color variables and CSS names, main map view, civ info panel (example civ "Vaelor"), history log.
- **Panels:** dark see-through panels over the map, brass accent color.
- **Type:** Instrument Sans for UI, EB Garamond for place names.
- **Territories:** civ colors at 30% tint.
- **Note:** the mockup map was drawn in the older vector style. Use it for panels, colors and type only; the map is reference.
- **Known fixes:** two top-bar age labels sit too close; one mountain label is partly hidden.

---

## Part 7. Every feature that was already in the docs

Merged from VISION.md (V), CIV_IDEAS.md (C), CLAUDE.md (R) and the Dec 19 improvements review (I). Where a feature appears in more than one file, it is listed once with all its sources. Milestones follow the build plan; Later means after M6 in the build order.

### Core loop and world (built first)
- Generated map from a world code: continents, rivers, mountains, coasts, climate bands. M1. (V)
- Voronoi regions, height, coasts, rivers, climate bands; same seed gives an identical map hash. M1. (V)
- Climate that follows physics: rain shadows, rivers following drainage, sensible biomes (mapgen4 wind model, O'Leary pipeline). M1. (V, C)
- World settings sliders: landmass count, world age, temperature, sea level. M1. (C)
- Reject and regenerate bad worlds. M1. (V, C)
- Fixed map sizes so integer zoom fits; noise on Voronoi edges. M1. (I)
- Tribes spawn in good land, grow, settle, spread and split. M2. (V)
- Nomads and herders as their own kind of society; maps not left empty. M2 to M3. (C)
- Settlements join into civs with borders, capitals and names; civs expand, fight and split when too big. M3. (V)
- Uneven start: good crops and animals give farming first. M4. (V)
- Map shape matters: ideas spread within a climate band, slowly across deserts, jungles, mountains. M4. (V)
- Each region holds a few culture shares, not individual people (decide before M3). M3 to M4. (C)
- Ages you can see: tribal, ancient, medieval, each adding one visible map change. M5. (V)
- Each age needs new causes of change, not just new sprites; M5 check tests for that. M5. (C)
- Speed control: pause, slow, fast, very fast. M6. (V)
- Less detail far away so the sim stays smooth. M6. (V) Flagged in the improvements review as breaking same-seed history if it depends on the camera. (I)
- Same code, same history (world codes). (V, R)

### Pressures, disparity and collapse
- Four pressures: scarcity, overreach, memory, chronicle. (V)
- Scarcity: famine, drought and land shortage push migration and war. M4. (V)
- Overreach: big empires get hard to run and break apart. M4. (V)
- Loyalty falls with travel distance to the capital and cultural difference (concrete overreach formula). M3 to M4. (C)
- Strain from inside instead of caps; no hard anti-snowball rules or resets. (C)
- Collapse shaped by its cause: treasury, lost war, succession, famine. M4. (C)
- Internal decay: population pressure, elite overproduction, empty treasury, lost legitimacy (structural-demographic theory). M4. (V)
- Treasury as the state's health bar. M4. (C)
- Plague, drought and famine with odds from conditions (crowding, contact, climate), never a timer. M4. (V, C)
- Plague follows contact links and hits crowded cities hardest. M4. (C)
- One contact network carries tech, faith and plague. M4. (C)
- Knowledge can be lost on collapse and regained through contact. M4 to M5. (C)
- Military frontiers: military tech spreading from steppe edges (Turchin). (V)
- Isolation, contact shock, resources, catching up, different tech paths. Later. (V)
- Rare great crises only as emergent events whose odds rise from conditions. Later. (C)

### Politics, war and diplomacy
- Wars with goals (border, claim, grudge, famine raid) and peace terms (cede, vassal, tribute, white peace). M3. (C)
- Armies as abstract strength per front, shown as 8x8 markers between regions. M3. (C)
- Random-ish war targets, not "attack the weakest". M3. (V, C)
- Civ temperament (boldness) that stays consistent, seeded from culture. M3. (C)
- Each civ only knows the civs it has met; first contact is an event. M3. (C)
- Capital moves when the old one falls. M3. (C)
- Mortal rulers with age, two or three traits and an heir; succession crises. M4. (C)
- Succession splits with a cause (heir's share, rebel duke). M4. (C)
- Rebels can join another kingdom or win their own state. M4. (C)
- Failure leaves claimants, exiles and reconquest wars. M4 to M5. (C)
- Grudges and treaties remembered for generations (Memory pressure). M4. (V, C)
- Government stages from size and age first (tribe, chiefdom, kingdom, empire); full types Later. (V, C)
- Revolutions, colonies and independence, royal marriages, treaties and betrayal, alliances and unions. Later. (V)
- Coalitions only among neighbors who are actually threatened. M4 or Later. (C)
- Vassals and factions. Later. (C)
- Military eras: spears to drones. Later. (V)

### Culture, religion and story
- Culture drift: languages, religions and flags change as civs split. Later. (V)
- Languages: old city names linger on later maps. Later. (V)
- Civs earn traits from their own history. M4 to M5. (C)
- Cultures built from parts that can split and blend; culture must change behavior. Later. (C)
- Never swap a civ's identity in one step without a logged reason (a rule, no cost). (C)
- Slow assimilation and conversion (Victoria 3 rates). Later. (C)
- Religions that arise, spread like a contagion, split into sects and start holy wars; new faiths born in hard times; schism as a crisis. Later. (V, C)
- No missionary spam, no religious victory. (C)
- Great people, golden ages, one-sided histories, myths that change, dark ages, ruins, archaeology. Later. (V)

### Chronicle
- History log: every big event written in plain sentences with its year. M5. (V)
- Events cross as a small list per tick: year, type, civs, region, short text. (R)
- A cause field on every event (contract change before M5 locks the golden run). M5. (C)
- Named wars with an after-action summary; decisive battle of each war named. M5. (C)
- Kingdom lifespan stated when a kingdom falls. M5. (C)
- Era names from the world's state, plus a chapter every century. M5. (C)
- Chained odds so events form arcs. M4. (C)
- Qud-style templates for flavor text only; real causes come from the sim. M5. (V, C)
- Pacing director only as a timing nudge if M4 is dull, never spawning events. After M4. (C)
- Hall of fame instead of a winner. M6. (C)
- BCE countdown calendar. (I)
- Importance score and chronicle throttling. (I)

### Watching tools and UI
- Click a civ or city for its story so far. M6. (V)
- Record history from tick one (owner per region per year plus events). M3. (C)
- Replay timelapse and timeline scrubber. M6 or Later. (V, C)
- Follow camera, event alerts, pin and alerts. M6. (V, C)
- Map modes: culture, faith, tech level, alliances, occupation, names. M6. (C)
- "Why" panels. M6. (C)
- Stats graphs: population, wars per century, rich-poor gap. Later. (V, C)
- Zoom levels from empires to one city's streets. Later. (V)
- Music by age. Later. (V)
- Filterable legends browser. Later. (C)
- Auto camera documentary mode. (I)
- Per-civ age instead of a global age bar. (I)
- Missing screens: start, save, end. Contrast and colorblind checks. Two age labels too close, one mountain label hidden. (I, V)
- Figma UI: dark see-through panels, brass accent, Instrument Sans for UI, EB Garamond for place names, civ colors at 30% tint. (V, R)

### Art rules
- Pixel art map, one biome color per map pixel, WorldBox style. (V, R)
- Nearest-neighbor scaling, whole-number zoom only (1x, 2x, 4x, 8x). (V, R)
- One fixed palette in art-direction.md; no new colors without updating it. (V, R)
- Sprites 16x16 for settlements, 8x8 for markers and units, as color-index grids in code. (V, R)
- Settlements grow: camp, village, town, walled town, castle. (V, R)
- Civ colors: a fixed set of 12, tinted overlay plus a solid border. (V, R)
- No AI-generated images; placeholder blocks until sprites exist; one CC0 pack at most. (V, R)

### Engineering rules and targets
- Rust core compiled to Wasm in a Web Worker; TypeScript, Vite and PixiJS front end; HTML and CSS panels. (V, R)
- No Bevy, no server, no networking, no extra engines in this build. (V, R)
- The core owns all state; the browser only reads. (R)
- Era-based ticks: tick length depends only on the in-game date; speed changes only ticks per second; the map animates between ticks. (R, V, decided 19 Dec 2026)
- All randomness from rng.rs (seeded ChaCha), one stream per subsystem; never sample usize; no NaN in saved state. (V, R)
- Golden run: seed 42 for 500 years must match the saved event list. (V, R)
- Ids never reused. (R)
- Map data as typed-array views, no per-frame copies. (R)
- Stay in your lane: web jobs never edit core and the other way round. (R)
- Targets: 200 to 500 regions to start, 60 fps, a CK3-like watch speed and a fast skip speed. (V)
- Late-run speed check: tick time at year 1,000 within 1.5 times year 100. M6. (C)
- Content as data files (ages, tech, cultures, names) from M4; mod loading Later. (C)
- Scenario and map editor. Later. (C)
- Licensing: copy code only from MIT, Apache-2.0, ISC, BSD or CC0; GPL for ideas only; NC data not shipped. (V, R)

### Later ages
- Age of sail (ships, new continents, colonies), industrial (railways, cities, smoke), modern (world wars, alliances, nuclear scars, city lights), information (fast-spreading ideas and revolutions), space (satellites, moon base, Mars colony, colony ships). (V)
- Climate eras, disasters, trade routes, money and crashes, huge building projects, migrations, pollution. Later. (V)

### Cut for now (not built, kept so nobody re-adds them by accident)
- Fantasy mode, what-if rewind, globe view, terraforming and colony rebellions, superpowers and cold wars, wildlife sim, optional nudges, colony ship ending. (V)
- Cautions from CIV_IDEAS, built only in the form Part 2 gives them: no god powers or nudges; LLM narration only as a CONFLICT row; one ruler and heir per civ rather than a full CK3 character sim; production chains only from the industrial age (A5); emergent crises, never scripted ones; no infinite maps; abstract armies, not unit combat; the full encyclopedia after the core is recorded. (C)

VISION.md's own feature list ("Part 2. Every feature idea") is fully merged into this part and Part 8.

---

## Part 8. The full numbered feature list

### How to read a line

`- 0123 Idea. [M4 S cheap] (source)`

- **Number:** stable id, so a job brief can say "do 0123".
- **Milestone:** M0 to M6 from the build plan, L for Later (ages 1 to 3, built after M6 in the build order), A4 to A8 for the later ages (A4 sail, A5 industrial, A6 modern, A7 information, A8 space). All of them get built; the tag only sets the order.
- **Effort:** S a few small jobs, M a real sub-feature, L milestone-sized, XL its own project. Same scale as CIV_IDEAS.md.
- **cheap:** fits one session on a cheap coding model (DeepSeek Flash or similar): one file group, a clear test, no contract change, no design calls.
- **docs:** the idea spells out a feature that is already in VISION.md, CIV_IDEAS.md, CLAUDE.md, the Figma file or the Dec 19 improvements review. These are not counted as new.
- **CONFLICT:** clashes with a rule in VISION.md or CLAUDE.md. The note says which rule. Not built until that rule is changed on purpose.
- **CONFIRMED CORE:** you confirmed it on 19 Dec 2026.
- **Source:** where the idea came from. Codes are in the key below. **own** means I came up with it while working through that system, usually inspired by the group's sources but not copied from one place. **genre:** means a mechanic I know from that game but did not re-check on 19 Dec, so treat the attribution as unverified.

#### Source key

| Code | Source | Checked |
|---|---|---|
| WB (with votes) | WorldBox IdeaBox suggestion board, ideabox.featureupvote.com | Top 50 list read 19 Dec 2026; vote counts as shown that day |
| DF | Dwarf Fortress wiki: World, World activities, Ages, Legends, Parameters | World activities read 19 Dec; others via CIV_IDEAS and VISION.md |
| SoS | Songs of Syx wiki, World page (songsofsyx.com/wiki) | Read 19 Dec (stored copy) |
| WHS | Worlds: History Simulator itch page (current and planned features), MIT | Read 19 Dec (stored copy dated 18 Dec) |
| CIVS | ftomassetti/civs on GitHub, Clojure, Apache-2.0: bands to tribes and chiefdoms, migration, languages, farming | Read 19 Dec |
| PRE | Aperocky/prehistoric on GitHub: production per tile, labor drafts, markets, inflation, buildings from crowds. No license stated | Read 19 Dec |
| Historia (yetty123) | yetty123/historia on GitHub: agent-based economic sim drives history, JSON export. No license stated | Read 19 Dec |
| Nick Peters-Luciani | Nick Peters-Luciani's history generator page: civ personalities, layered processes, natural events | Read 19 Dec |
| YEM | yemmlie's Crusader Kings 2 History and Map Generator mod, via PC Gamer | Article read 19 Dec |
| neighborly | ShiJbey/neighborly on GitHub: agent-based settlement sim for narrative | Topic listing read 19 Dec, README not read |
| CK3 | CK3 dev diaries (0, 17, 36, 79) and forum threads | Dev diary 36 read 19 Dec; others via CIV_IDEAS |
| V3, EU5, OW, QUD, CultGame, Epitaph, RimWorld | Victoria 3 and EU5 dev diaries, Old World designer notes, Caves of Qud paper, CultGame devlog, Epitaph blog, RimWorld wiki | Via CIV_IDEAS.md (opened 18 Dec) |
| TUR, GUARD | Turchin et al. 2013, structural-demographic theory, Secular Cycles; the Turing Institute's GUARD replication | Via VISION.md (opened 16 Dec) |
| AZ, mapgen4, O'Leary, WorldEngine, UN, FC, URR, genworldvoronoi, zompist, WALS, Axelrod, Jansson, Seshat, Cliopatria, HYDE, Maddison, D-PLACE | Repos, papers and datasets in VISION.md's research library | Via VISION.md (opened 16 Dec) |
| khalidibnwalid map-generator, Ages of Conflict | Repo and game named in VISION.md and CIV_IDEAS | Via those files |
| Paradox AARs, Secular Cycles, Diamond, Rhye's and Fall | Hands-off "history of the world" write-ups on the Paradox forum; Turchin and Nefedov's book; Jared Diamond's ideas as summarized in VISION.md | Via CIV_IDEAS.md and VISION.md |
| VISION.md, CIV_IDEAS, CLAUDE.md, Figma, improvements review, your Dec 19 message | Your own docs and messages | Your files |

### The ideas, by system

#### 1. Pacing, time and the calendar

> Sources: your Dec 19 message (CK3-style pacing), CK3 dev diary 36 "Gotta go fast" (daily ticks, AI council tasks only monthly, max speed covers about 950 to 1,500 days a minute), the Dec 19 improvements review (top speed too slow for a 10,000-year run), Worlds: History Simulator planned time-lapse. Rows marked own are mine.

- 0001 Speed ladder built for watching: 1 year per 10 s (watch), 1 per 2 s, 1 per s, 10 per s, 100 per s. [M6 S cheap] **STORY FIRST.** (own)
- 0002 Auto-slow to watch speed when a big event starts nearby or in a pinned civ, then return to the old speed. [M6 S] **STORY FIRST.** (CK3, own)
- 0003 Auto-pause rules the watcher sets: war declared, capital falls, ruler dies, new faith, first contact. [M6 S cheap] (CK3, CIV_IDEAS)
- 0004 Season strip in the top bar that animates through spring, summer, autumn, winter, even when a tick is longer than a year. [M6 S cheap] (own)
- 0005 Visual interpolation between ticks: borders, armies and building progress glide instead of jumping. [M6 M] (own)
- 0006 Every construction stores a start date and a finish date so the renderer can draw it growing between ticks. [M3 S] **CONFIRMED CORE.** (own)
- 0007 Era-based tick scheduler: tick length is a function of the in-game date only, never the camera or speed; ships with one fixed length first so era lengths are a config change. [M0 M] **CONFIRMED CORE.** (CK3, your Dec 19 decision)
- 0008 Era tick table in data: multi-year steps in the tribal age, finer each age, days or weeks from the classical age on. [M4 S] **CONFIRMED CORE.** (CK3, your Dec 19 decision)
- 0009 Era-aware default speed: slow in tribal ages where little moves, faster once the map is busy. [M6 S] (own)
- 0010 Calendar that counts BCE down to a year zero the world itself picks (first city, first writing). [M5 S docs] (improvements review)
- 0011 Each culture keeps its own calendar and era names; the UI shows the global year beside it. [L M] (own)
- 0012 "Skip to the next interesting thing" button that runs at top speed until an event above an importance score. [M6 S] **STORY FIRST.** (own)
- 0013 Importance score per event so speed rules, alerts and the chronicle share one ranking. [M5 S docs] **STORY FIRST.** (improvements review)
- 0014 Time budget meter showing how many sim years per real minute the current speed gives. [M6 S cheap] (own)
- 0015 Long-run mode tuned for multi-hour sessions, with a clock of real time watched in the stats. [M6 S cheap docs] (your Dec 19 message)
- 0016 Day and night cycle on the map, cosmetic only, faster than the year. [L S] (WHS)
- 0017 Slow-motion for battles: when the camera is on a battle, the renderer stretches its animation. [L M] (own)
- 0018 Speed presets named for how you watch: Documentary, Chronicle, Centuries. [M6 S cheap] (own)
- 0019 Bookmark a year and jump the replay back to it. [L S] (own)
- 0020 Year counter that shows the age name and the dominant power of the moment. [M5 S cheap] (own)
- 0021 Pacing target per age written into build-plan.md so tuning has numbers to hit. [M4 S] (own)
- 0022 Background run: simulate ahead at full speed while the screen shows a slower replay buffer. [L M] (own)
- 0023 Buffer bar like a video player: how far the sim has run ahead of what you are watching. [L S] (own)
- 0024 Per-age tick budget so the core never spends more than a set number of ms a year. [M6 S] (CK3)
- 0025 Real-time "construction ticker" panel listing works finishing this decade. [L S] (own)
- 0026 Speed changes logged in the save so a replay can match what the watcher saw. [L S] (own)
- 0027 Run length estimate at world setup: "about 6 hours at Chronicle speed to reach the medieval age". [M6 S] (own)
- 0028 Calm periods compress: if nothing above an importance threshold happens for 50 years, speed up. [M6 S] **STORY FIRST.** (own)
- 0029 A "one generation" step button that advances 25 years then pauses. [M6 S cheap] (own)
- 0030 Clock styles: Roman numerals for ancient feel, plain digits later. [L S cheap] (own)
- 0031 Tick-rate independence test: same seed at 1x and 100x gives the same event list. [M0 S cheap docs] (CLAUDE.md rule 4)
- 0032 Time-of-year events: harvests in autumn, campaigns in summer, winter halts armies. [L M] (CK3, own)
- 0033 Option to show months only when the camera is zoomed in on a city. [L S] (own)
- 0034 Age transition slow-down: the year an age starts runs at watch speed with a banner. [M5 S] **STORY FIRST.** (own)
- 0035 "While you were away" summary when the tab regains focus after a long skip. [M6 S] (own)
- 0036 Speed ramp instead of a jump so the map never snaps. [M6 S cheap] (own)
- 0037 Pause still lets you pan, click and read everything. [M6 S] (own)
- 0038 Hotkeys for speed 1 to 5 and space to pause, matching Paradox games. [M6 S cheap] (CK3)
- 0039 Generation counter: years shown alongside "generation 12 since the first city". [M5 S cheap] (own)
- 0040 Slow-time lens: hold a key to drop to watch speed only while held. [M6 S cheap] (own)
- 0041 Watch-time milestones: "you have watched 1,000 years" toast, no rewards. [M6 S cheap] (own)

#### 2. Terrain and map generation

> Sources: Martin O'Leary terrain notes (MIT), mapgen4 (Apache-2.0), WorldEngine (MIT), Dwarf Fortress world gen and its Parameters page, Worlds: History Simulator planned features (plates, ocean currents, bigger worlds), Nick Peters-Luciani's history generator (layered processes), Songs of Syx world settings.

- 0042 Plate-based continents: a few plates flood-filled, mountains where they meet. [L M] (Red Blob planet gen, WHS)
- 0043 Shield, fold-mountain and rift-valley terrain types tied to plate edges. [L M] (WorldEngine)
- 0044 Volcanic island chains along hotspots. [L S] (own)
- 0045 Fjord coasts in cold high-latitude regions. [L S] (own)
- 0046 Deltas where large rivers meet the sea, marked as fertile land. [M1 S] (own)
- 0047 Floodplains along lower rivers with a fertility bonus. [M1 S] (own)
- 0048 Lakes from depression filling, with outflow rivers. [M1 S] (O'Leary)
- 0049 Endorheic basins: rivers that end in salt lakes in dry interiors. [M1 S] (O'Leary, own)
- 0050 Marshes and wetlands where drainage is poor. [M1 S] (WorldEngine)
- 0051 Karst and cave regions that later host hideouts and shrines. [L S] (own)
- 0052 Passes: low points in mountain ranges become named chokepoints. [M3 S] (own)
- 0053 Straits and isthmuses detected and named for later naval and canal stories. [M3 S cheap] (own)
- 0054 Coastline noise so Voronoi edges stop looking straight. [M1 S docs] (improvements review)
- 0055 Height-map preview at 1x while the world generates. [M1 S cheap] (own)
- 0056 World templates: Pangaea, continents, archipelago, inland sea, single island. [M1 S] (DF, SoS)
- 0057 Sea level slider that also changes how many land bridges exist. [M1 S] (WHS)
- 0058 World age slider: young worlds are jagged, old worlds are eroded flat. [M1 S] (DF Parameters)
- 0059 Erosion pass count as a setting. [M1 S cheap] (O'Leary)
- 0060 Reject-and-regenerate checks: too little land, no rivers, no good farmland. [M1 S] (DF, CIV_IDEAS)
- 0061 Map quality score printed after generation (land share, river count, biome spread). [M1 S cheap] (own)
- 0062 Rivers drawn wider downstream based on flow. [M1 S] (mapgen4)
- 0063 River names generated by the culture that first settles the source. [M3 S] (own)
- 0064 Mountain ranges and peaks get names when first seen by a civ. [M3 S] (own)
- 0065 Map regions sized by terrain cost so mountains have fewer, larger regions. [M1 M] (own)
- 0066 Two map layers: fine pixel layer for looks, region graph for the sim. [M1 M] (VISION.md, own)
- 0067 Fixed map sizes (small, medium, large) so integer zoom always fits. [M1 S docs] (improvements review)
- 0068 Biome blending dither at pixel level using only palette colors. [M1 S] (art rules, own)
- 0069 Snow line that moves with climate eras. [L S] (own)
- 0070 Coastal shelves in a lighter sea color, where fishing is good. [M1 S cheap] (own)
- 0071 Ocean depth zones (shelf, open sea, deep ocean) that later limit early ships. [A4 S] (own)
- 0072 Ocean currents that carry ships and warm coasts. [A4 M] (WHS)
- 0073 Islands get a remoteness score used by isolation and contact rules. [M2 S cheap] (own)
- 0074 Hidden mineral deposits placed by geology: tin near granite, coal in old basins. [L M] (WorldEngine, own)
- 0075 Salt deposits and salt routes. [L S] (own)
- 0076 Obsidian and flint sources that matter in the tribal age. [M2 S] (own)
- 0077 Map export as PNG at any time, with or without borders. [M6 S cheap] (own)
- 0078 Map seed string shown as words ("amber-river-falcon") for easy sharing. [M1 S cheap] (own)
- 0079 Holdridge-style life zones instead of a hand-made biome table. [M1 M] (WorldEngine)
- 0080 Rain shadow behind mountain ranges. [M1 S] (mapgen4, CIV_IDEAS)
- 0081 Prevailing winds by latitude band (trade winds, westerlies). [M1 S] (mapgen4)
- 0082 Land bridges that open and close with ice ages. [L M] (own)
- 0083 Map generation stages shown as a short animation before the first tribe spawns. [M1 S] (own)
- 0084 Process chain for generation steps that can be added or removed without touching others. [M1 M] (Nick Peters-Luciani generator)
- 0085 Map wraps east-west as an option so there are no edge-of-world dead ends. [L M] (genre: Civ series)
- 0086 Named seas, bays and gulfs generated once a coastal culture exists. [M3 S cheap] (own)
- 0087 Badlands and canyon terrain in dry eroded uplands. [L S] (own)

#### 3. Climate, weather and seasons

> Sources: mapgen4 wind and rain, WorldEngine (temperature, Holdridge), Worlds: History Simulator (planned climate change), Songs of Syx (warm, temperate, cold climates change farming), VISION.md climate eras, CIV_IDEAS conditional disasters. Rows marked own are mine.

- 0088 Climate bands drive what each region can grow and herd. [M1 S] (SoS)
- 0089 Year-to-year weather noise: good and bad harvest years from a seeded climate stream. [M4 S cheap] (own)
- 0090 Multi-year droughts that build slowly and are logged when they start and end. [M4 S docs] (CIV_IDEAS)
- 0091 Monsoon regions with a wet and dry season that matter for armies. [L M] (own)
- 0092 Little ice ages that lower harvests across a latitude band for decades. [L M docs] (VISION.md)
- 0093 Warm periods that open northern farmland. [L M docs] (VISION.md)
- 0094 Volcanic winter after a big eruption: one to three cold years worldwide. [L M] (own)
- 0095 Desertification where overgrazing meets drought. [L M] (own)
- 0096 River floods tied to rainfall upstream, good soil after, damage during. [M4 S] (own)
- 0097 River course changes over centuries, leaving old cities dry. [L M] (own)
- 0098 Coastline change: rising seas drown low cities late in the run. [A6 M docs] (VISION.md)
- 0099 Storms and hurricanes along warm coasts that sink fleets. [A4 S] (own)
- 0100 Snowfall that closes mountain passes in winter. [L S] (own)
- 0101 Weather overlay map mode: rain, temperature, drought. [M6 S cheap] (own)
- 0102 Climate history graph for each region. [L S] (own)
- 0103 Climate refugees: migrations logged with the climate shift as cause. [L S docs] (CIV_IDEAS)
- 0104 Regional climate memory: chronicle phrases like "the long drought of Ashvar". [M5 S] (own)
- 0105 Temperature anomaly as one number per region per year, saved for replay. [L S] (own)
- 0106 Wind-driven sea routes in the age of sail. [A4 M] (own)
- 0107 Climate affects disease: malaria-style fevers in hot wetlands. [L S] (own)
- 0108 Glaciers that advance and retreat on the map. [L M] (own)
- 0109 Fog and haze effects on coasts, cosmetic. [L S] (own)
- 0110 Harvest calendar per biome used by the season strip. [L S] (own)
- 0111 Orbital cycle setting at world creation: stable, mild cycles, harsh cycles. [L S] (own)
- 0112 Climate tipping points late in the run from pollution. [A6 M docs] (VISION.md)
- 0113 Weather fronts drawn as moving cloud sprites over the world. [L S] (SoS)
- 0114 Ash clouds from volcanoes drift with the wind. [L S] (own)
- 0115 Climate belts shift on a long sine wave so no world stays frozen forever. [L S] (own)
- 0116 Drought index shown in the region panel. [M6 S cheap] (own)
- 0117 Famine always logs its weather cause when there is one. [M5 S cheap docs] (CIV_IDEAS)
- 0118 Climate archaeology: late civs find signs of old climates (dry riverbeds). [L S] (own)
- 0119 Per-season army attrition modifiers. [L S] (own)
- 0120 Ice-free ports as a resource for later naval powers. [A4 S] (own)
- 0121 Regional "good years" streak that can trigger a golden age check. [L S docs] (VISION.md)

#### 4. Ecology, wildlife and resources

> Sources: Songs of Syx (resources that run out and slow production), Worlds: History Simulator (planned crops and domesticated animals), Aperocky/prehistoric (gatherers, fishers, farmers per tile), Nick Peters-Luciani (special plant, animal and mineral resources), WorldBox IdeaBox (domestic animals 1.5K, extra animals 634, prehistoric biome 672). VISION.md cut wildlife sim; rows here stay abstract.

- 0122 Domesticable plants per region drawn from biome: wheat-like, rice-like, maize-like, tubers. [M2 M] (VISION.md uneven start, WHS)
- 0123 Domesticable animals per region: cattle, horses, camels, llama-like, none. [M2 M] (VISION.md, WB 1.5K)
- 0124 Horses unlock steppe nomads and cavalry, and are rare by design. [M3 S] (TUR, own)
- 0125 Game abundance per region that falls with hunting pressure. [M2 S] (own)
- 0126 Fish stocks along coasts and rivers. [M2 S] (PRE)
- 0127 Forests shrink as settlements grow and regrow when abandoned. [M4 M] (own)
- 0128 Deforestation visible on the map as pixels turn from forest to field. [M4 S] (own)
- 0129 Soil fertility that drops with overuse and recovers with fallow. [L M] (own)
- 0130 Terraces on hillsides once a culture learns them, shown as a pixel pattern. [L S] (own)
- 0131 Irrigation along rivers in dry regions doubles yield. [M4 S] (own)
- 0132 Salinization from long irrigation in dry lands. [L S] (own)
- 0133 Resource exhaustion that halts production for a time, then slows it. [L S] (SoS)
- 0134 Mines that deplete and leave scars on the map. [L S] (SoS, own)
- 0135 Luxury resources (dyes, spices, amber, silk-like) that pull trade. [L M] (own)
- 0136 Strategic resources by age: flint, copper, tin, iron, horses, timber, coal, oil. [L M docs] (VISION.md)
- 0137 Crop spread through contact, like the Columbian exchange. [L M] (own)
- 0138 Animal extinctions logged when hunting pressure wipes out game. [L S docs] **CONFLICT:** VISION.md cut wildlife as a sim; keep as a number per region only. (VISION.md)
- 0139 Sacred groves and animals that a culture protects. [L S] (own)
- 0140 Pests and blights that hit one crop type. [L S] (own)
- 0141 Famine foods: cultures with tuber crops suffer less in grain failures. [L S] (own)
- 0142 Wild herds drawn as 8x8 sprites in empty plains. [L S] (WB, own)
- 0143 Megafauna in the tribal age that dies out as people spread. [L S] (WB prehistory 467)
- 0144 Timber as the limit on early shipbuilding. [A4 S] (own)
- 0145 Firewood shortage pushing early coal use. [A5 S] (own)
- 0146 Fertility map mode. [M6 S cheap] (own)
- 0147 Resource discovery events: "copper found in the Teshi hills". [M4 S] (own)
- 0148 Pastoralism vs farming split per region based on rainfall. [M2 S docs] (D-PLACE idea in VISION.md)
- 0149 Wild food carrying capacity sets tribal population limits. [M2 S] (CIVS)
- 0150 Agricultural revolution timing as a per-region probability from crops and animals. [M2 S docs] (VISION.md)
- 0151 Carrying capacity rises with each farming tech. [M4 S] (own)
- 0152 Ecological collapse: overused regions lose population for a century. [L M] (own)
- 0153 Fisheries collapse from overfishing late in the run. [A5 S] (own)
- 0154 Rewilding after a plague empties a region. [L S] (own)
- 0155 Each resource has a sprite icon at 8x8. [L S cheap docs] (art rules)
- 0156 Resource rarity setting at world creation. [M1 S cheap] (own)
- 0157 Bees, wine and olives as cultural flavor goods with no simulation cost. [L S cheap] (own)
- 0158 Gold rushes that pull migrants to a new find. [A5 S] (own)
- 0159 Biome change over centuries from farming and climate. [L M] (own)
- 0160 Resource list in the region panel. [M6 S cheap] (own)
- 0161 Crop failure correlation: neighbors on the same crop fail together. [L S] (own)
- 0162 Horses spread with trade and war, so cavalry arrives in waves. [L S] (genre: history of the horse, own)

#### 5. Population and demography

> Sources: EU5 pops and Victoria 3 assimilation numbers (via CIV_IDEAS), ftomassetti/civs (bands to tribes to chiefdoms, nomadic to sedentary), HYDE 3.2 and Maddison for calibration (VISION.md), structural-demographic theory (Turchin), Songs of Syx (growth from sanitation, climate preferences drive immigration).

- 0163 Each region holds a few population groups, each with culture, faith and class shares. [M3 M docs] (CIV_IDEAS)
- 0164 Logistic growth toward carrying capacity per region. [M2 S cheap] (own)
- 0165 Birth and death rates that change with age and tech. [M4 S] (HYDE)
- 0166 Urban share per region, rising with trade and tech. [M4 S] (HYDE)
- 0167 Cities as population sinks: more deaths than births until sanitation tech. [L S] (SoS, own)
- 0168 Lifestyle stages: nomadic, semi-sedentary, sedentary. [M2 S] (CIVS)
- 0169 Band, tribe, chiefdom, state as the size-and-complexity ladder. [M2 S] (CIVS, CIV_IDEAS)
- 0170 Population pyramid per civ, simplified to young, adult, old. [L M] (own)
- 0171 Wars cost young adults and leave a gap that shows decades later. [L S] (own)
- 0172 Baby booms after famines and wars end. [L S] (own)
- 0173 Elite share of population tracked for elite overproduction. [M4 S] (TUR)
- 0174 Wage proxy: land per worker, used for unrest. [M4 S] (TUR)
- 0175 Class groups: farmers, herders, artisans, priests, warriors, nobles, merchants. [L M] (WB professions 612)
- 0176 Slavery and serfdom as labor systems that appear and get abolished. [L M] (WB slaves 684)
- 0177 Literacy rate per civ. [L S] (own)
- 0178 Life expectancy per civ shown in stats. [L S cheap] (own)
- 0179 Assimilation at a slow base rate, none in a group's homeland. [L S] (V3 dev diary 47)
- 0180 Conversion separate from assimilation. [L S] (V3 dev diary 47)
- 0181 Population density map mode. [M6 S cheap] (WHS)
- 0182 Population history graph for each region. [L S cheap] (own)
- 0183 Census events every 50 years in literate civs, logged. [L S cheap] (own)
- 0184 Refugee flows from war zones to neighbors. [L M docs] (CIV_IDEAS)
- 0185 Diaspora communities that keep their culture in foreign cities. [L M] (own)
- 0186 Ghettos and quarters in big cities, shown as colored districts at close zoom. [L M] (own)
- 0187 Population cap per region tied to food, not a flat number. [M2 S] (own)
- 0188 Famine deaths scaled by how far population is over capacity. [M4 S] (own)
- 0189 Labor shortage after plague raises wages and weakens nobles. [L S] (TUR, own)
- 0190 Gender roles as a cultural trait affecting who rules and fights. [L S] (CK3)
- 0191 Polygamy and inheritance customs that change succession odds. [L S] (CK3)
- 0192 Fertility shift in modern ages (demographic transition). [A6 M] (own)
- 0193 Urbanization wave in the industrial age. [A5 M docs] (VISION.md)
- 0194 Megacities in the modern age. [A6 S] (own)
- 0195 Population counts shown with sensible rounding ("about 40,000"). [M6 S cheap] (own)
- 0196 Population migration toward better wages between regions. [L M] (SoS)
- 0197 Climate preference per culture affects where its people migrate. [L S] (SoS)
- 0198 Disease immunity per population that grows after exposure. [L S docs] (VISION.md contact shock)
- 0199 Founder populations: new settlements copy a share of the parent's traits. [M2 S cheap] (own)
- 0200 Population collapse thresholds that turn a city into a ruin. [M4 S] (own)
- 0201 Abandoned regions slowly resettled by neighbors. [M4 S] (own)
- 0202 Calibration test: global population curve stays within a band of HYDE's shape. [M4 S] (HYDE)
- 0203 Nobles and commoners can belong to different cultures (conquest elites). [L M] (own)
- 0204 Population tooltips list the top three cultures and faiths. [M6 S cheap] (own)
- 0205 Peasant uprisings when wages fall below a floor. [M4 S] (TUR)
- 0206 Seasonal labor: farming peaks limit summer armies. [L S] (own)

#### 6. Settlements, buildings and construction you can watch

> Sources: your Dec 19 message (see them building in real time), WorldBox IdeaBox (castles 1.1K, walls 4.2K, buildings by biome 1.1K, slums 495), Songs of Syx (buildings tied to admin points), Aperocky/prehistoric (buildings form when enough people gather, upgrade or decay with upkeep), Victoria 3 construction (national construction queue, via PCGamesN), CLAUDE.md sprite rules.

- 0207 Settlement sprite grows camp, village, town, walled town, castle. [M5 S docs] (CLAUDE.md)
- 0208 Construction projects as world objects with a start date, a finish date and a progress value. [M3 S] (own)
- 0209 Scaffolding sprite drawn over a settlement while something is being built. [L S cheap] **CONFIRMED CORE.** (own)
- 0210 Build queue per civ: walls, temples, palaces, roads, granaries. [L M] (V3 construction)
- 0211 Building upkeep: unpaid buildings decay and change sprite. [L S] (PRE)
- 0212 Buildings form when a city passes size thresholds, not by choice. [M5 S] (PRE)
- 0213 Biome-styled buildings: mud brick in deserts, timber in forests, stone in hills. [L M] (WB 1.1K)
- 0214 Culture-styled sprite sets: 3 or 4 architecture families picked by culture. [L M] (own)
- 0215 Walls appear as a ring of pixels around walled towns. [L S] (WB 4.2K)
- 0216 Castles and forts on borders and passes as their own sites. [L M] (WB 1.1K)
- 0217 Wonders: one-off huge builds that take decades and stay on the map. [L M docs] (VISION.md huge projects)
- 0218 Wonder progress bar in the city panel and a visible half-built sprite. [L S] (own)
- 0219 Wonders can be abandoned half-built when the state collapses. [L S] (own)
- 0220 Ruins keep the sprite of the last building in a grey palette. [M5 S docs] (VISION.md ruins)
- 0221 Districts at close zoom: market, temple, palace, slums. [L L] (WB slums 495)
- 0222 City growth draws new houses on the pixel map ring by ring. [L M] (own)
- 0223 Farms spread around cities as field pixels. [M4 S] (own)
- 0224 Village founding events with a founder and a reason. [M3 S] (own)
- 0225 Hamlets and farmsteads as tiny sprites in the countryside. [L S] (DF sites)
- 0226 Monasteries, shrines and holy sites as their own map sites. [L S] (DF sites)
- 0227 Mines, quarries and lumber camps as resource sites. [L S] (SoS)
- 0228 Ports appear on coastal cities and grow with trade. [L S] (own)
- 0229 Bridges appear where roads cross rivers. [L S] (WB bridges 2.6K)
- 0230 Granaries that buffer famine. [M4 S] (own)
- 0231 Capital palace sprite. [M5 S cheap] (own)
- 0232 City names that change when conquered, with the old name kept in history. [M3 S docs] (VISION.md languages)
- 0233 City founders and founding legends in the city panel. [M5 S] (own)
- 0234 City population ranks: biggest 10 cities list. [M6 S cheap] (own)
- 0235 Cities can be sacked: sprite burns for a few years, then rebuilds smaller. [M3 S] (DF)
- 0236 Razed cities become ruins and their region drops to near zero. [M3 S] (DF)
- 0237 Rebuilding on ruins gives a bonus and a log line "rebuilt on the ruins of X". [L S docs] (VISION.md)
- 0238 City specializations: trade city, holy city, fortress city, capital. [L S] (own)
- 0239 City rivalry between two big cities of one civ. [L S] (own)
- 0240 Construction speed depends on population, wealth and tech. [L S] (V3)
- 0241 Stone becomes the building material once a tech is known, changing sprites. [L S] (own)
- 0242 Civ-wide building programs under strong rulers ("Builder king"). [L S] (own)
- 0243 Smoke plumes from industrial cities. [A5 S docs] (VISION.md)
- 0244 City panel shows "built this century" list. [L S cheap] (own)
- 0245 Settlement abandonment leaves a "deserted village" site. [M4 S] (DF)
- 0246 Planned cities: grid layout sprite for cultures with that trait. [L S] (own)
- 0247 Siege works drawn around besieged cities. [L S] (own)
- 0248 Building destruction in earthquakes, fires and floods. [L S] (own)
- 0249 Great fire events in dense timber cities. [L S] (own)
- 0250 Town walls upgraded in steps (palisade, stone, star fort) by age. [L S] (own)
- 0251 Watchtowers along long borders. [L S cheap] (own)
- 0252 Inns and waystations along trade roads. [L S] (own)
- 0253 Building tooltips that say who built it and when. [L S cheap] (own)
- 0254 Settlement count stats over time. [M6 S cheap] (own)
- 0255 Capital moves to a new city when the old one falls. [M3 S docs] (CIV_IDEAS)
- 0256 New capital built from scratch by ambitious rulers. [L S] (own)
- 0257 Settlement density limit so the map does not become a carpet of towns. [M3 S] (own)
- 0258 Building sprites drawn as palette index grids by agents. [M5 S cheap docs] (CLAUDE.md)
- 0259 Construction workers drawn as tiny moving dots at 4x zoom and above. [L M] (own)
- 0260 Colonies founded overseas start as camp sprites. [A4 S docs] (VISION.md)
- 0261 Building collapse animation (3 frames) when something is destroyed. [L S cheap] (own)
- 0262 City growth sound cue, very quiet. [L S] (own)
- 0263 Each completed project goes into the chronicle with its builder. [L S] (own)
- 0264 Housing pressure: when a city is full it spills a new village nearby. [M4 S] (own)
- 0265 Ghost town sprite for cities emptied by plague. [L S] (own)
- 0266 Construction stalls during famine, plague or war, and the half-built sprite waits. [L S] (own)
- 0267 Building stage sprites: foundation, frame, roof, done, so a watcher sees four steps. [L S cheap] **CONFIRMED CORE.** (genre: Manor Lords, Banished)
- 0268 Workforce shown as a bar under the project, filled by population and wealth. [L S] (genre: Victoria 3 construction)
- 0269 Grand projects named by the ruler who started them, renamed if a successor finishes. [L S] (own)
- 0270 Village to town promotion event with a short ceremony line in the chronicle. [M5 S cheap] (own)
- 0271 Defensive keep built first, then walls, then a city around it on frontiers. [L S] (genre: Mount & Blade, own)

#### 7. Roads, routes and infrastructure

> Sources: WorldBox IdeaBox (bridges 2.6K, land trade routes 521), Songs of Syx (trade carts move across the world map), VISION.md (huge building projects, ruins and roads later civs reuse), O'Leary (movement cost over slope and rivers). Rows marked own are mine.

- 0272 Roads appear between cities that trade often and lower travel cost. [L M] (WB 521, VISION.md)
- 0273 Road quality steps: track, paved road, highway, railway. [L S] (own)
- 0274 Old roads survive after the empire that built them falls, and later civs reuse them. [L S docs] (VISION.md)
- 0275 Mountain passes get road builds that change who can invade whom. [L S] (own)
- 0276 River travel as a cheap route for trade and armies. [M3 S] (own)
- 0277 Canals as huge projects linking rivers or seas. [L M docs] (VISION.md)
- 0278 Great walls along nomad frontiers. [L M docs] (VISION.md)
- 0279 Aqueducts that let cities grow past a water limit. [L S] (own)
- 0280 Lighthouses at busy ports. [A4 S cheap] (own)
- 0281 Trade carts drawn moving along roads. [L S] (SoS)
- 0282 Ships drawn moving along sea lanes. [A4 S] (SoS)
- 0283 Ferries and fords as river crossing points. [L S] (own)
- 0284 Bridges as sites that can be burned in wars. [L S] (WB 2.6K)
- 0285 Road network map mode. [M6 S cheap] (own)
- 0286 Travel cost graph shared by trade, armies, plague and culture spread. [M3 M docs] (CIV_IDEAS contact network)
- 0287 Imperial post roads that reduce overreach strain. [L S] (TUR, own)
- 0288 Roads decay without upkeep and vanish from the map after a century. [L S] (own)
- 0289 Toll stations and border posts on major roads. [L S] (own)
- 0290 Caravanserais across deserts. [L S] (own)
- 0291 Railways in the industrial age redraw which regions are close. [A5 M docs] (VISION.md)
- 0292 Highways and airports in the modern age. [A6 M] (own)
- 0293 Infrastructure score per region in the panel. [L S cheap] (own)
- 0294 Harbors that need a coastal pixel and a nearby forest. [A4 S] (own)
- 0295 Pontoon bridges during campaigns, temporary sprites. [L S] (own)
- 0296 Road builder rulers remembered in the chronicle ("the Long Road of Queen Hesta"). [L S] (own)
- 0297 Dams that create reservoirs on the map. [A5 M docs] (VISION.md)
- 0298 Tunnels through mountains late in the run. [A5 S] (own)
- 0299 Shipping lanes become trade arteries visible as faint dotted lines. [A4 S] (own)
- 0300 Distance to capital uses travel cost, not straight-line distance. [M3 S docs] (CIV_IDEAS)
- 0301 Infrastructure collapse after empire collapse shown as roads fading. [L S] (own)
- 0302 Strategic choke points list in the world panel. [L S cheap] (own)
- 0303 Bridges collapse in floods. [L S] (own)
- 0304 Frontier forts connected by military roads. [L S] (own)
- 0305 Irrigation canals drawn as thin blue pixel lines. [L S] (own)
- 0306 Port cities get a dock sprite overlay. [A4 S cheap] (own)

#### 8. Economy, production and trade

> Sources: Aperocky/prehistoric (production per tile, draft-based sharing, markets, inflation, decay of stockpiles), Historia by yetty123 (agent-based economic sim drives history), Songs of Syx (automatic trade between regions, taxes, resource exhaustion), EU5 and Victoria 3 via CIV_IDEAS (markets, opacity warning), Turchin (treasury and legitimacy). CIV_IDEAS warns that production chains are invisible on a pixel map; most rows here stay coarse.

- 0307 Treasury per civ as the state's health bar. [M4 S] (TUR, CIV_IDEAS)
- 0308 Tax income from population, trade and land. [M4 S] (SoS)
- 0309 Upkeep costs that grow with territory size. [M4 S docs] (CIV_IDEAS)
- 0310 Bankruptcy event that cuts legitimacy and army size. [M4 S] (TUR)
- 0311 Food surplus per region as the base of everything. [M2 S] (own)
- 0312 Stockpiles that spoil over time. [L S] (PRE)
- 0313 Tribute flows from vassals to overlords. [M4 S docs] (CIV_IDEAS)
- 0314 Raiding as an economy for nomads and coastal raiders. [M4 S] (DF bandit raids)
- 0315 Trade between neighbors happens automatically when one has surplus the other lacks. [L M] (SoS)
- 0316 Trade value carried on contact links, feeding tech and culture spread. [M4 S docs] (CIV_IDEAS)
- 0317 Trade routes named after their main good ("the Amber Road"). [L S] (own)
- 0318 Trade route disruption by war logged with its effect on both ends. [L S docs] (VISION.md)
- 0319 Markets as regions that set prices for a cluster of cities. [L L] (EU5, CIV_IDEAS)
- 0320 Coinage tech that boosts trade and taxes. [L S docs] (VISION.md)
- 0321 Debasement of coin by broke rulers, causing inflation. [L S] (PRE)
- 0322 Inflation as a number per civ. [L S] (PRE)
- 0323 Banks and lenders that fund wars and can be ruined by defaults. [L M docs] (VISION.md)
- 0324 Financial crashes that spread along trade links. [A5 M docs] (VISION.md)
- 0325 Merchant class power that grows with trade and pushes for republics. [L S] (own)
- 0326 Guilds that resist new tech. [L S docs] (CIV_IDEAS techs with downsides)
- 0327 Monopolies on luxury goods that cause wars. [L S] (own)
- 0328 Price shocks when a luxury source is cut off. [L S] (own)
- 0329 Wealth inequality index per civ (rich vs poor share). [L S docs] (VISION.md stats)
- 0330 Gap between richest and poorest civ shown as a graph. [M6 S cheap docs] (VISION.md)
- 0331 Economic golden ages from long peace and trade. [L S docs] (VISION.md)
- 0332 Smuggling around blockades. [A4 S] (own)
- 0333 Pirates preying on busy sea lanes. [A4 M] (WB pirates 1.2K)
- 0334 Privateers licensed by states. [A4 S] (own)
- 0335 Trade leagues of independent cities. [L M] (own)
- 0336 Free cities that buy independence. [L S] (own)
- 0337 Production as a few coarse sectors per civ: food, craft, luxury, war. [L M] (own)
- 0338 Production chains only from the industrial age on. [A5 L docs] (CIV_IDEAS)
- 0339 Factories and smoke tied to coal and iron. [A5 M docs] (VISION.md)
- 0340 Labor drafts: rulers take a share of local output, bandits can too. [L M] (PRE)
- 0341 Land ownership: crown, nobles, church, peasants. [L M] (CK3)
- 0342 Church tithes funding religious buildings. [L S] (own)
- 0343 Merchant republics funded by sea trade. [L S] (own)
- 0344 Economic map mode: wealth per region. [M6 S cheap] (own)
- 0345 Trade flow lines map mode. [L S] (own)
- 0346 Exports and imports list in the civ panel. [L S cheap] (own)
- 0347 Customs duties at borders. [L S] (own)
- 0348 Famine relief from granaries and allies. [L S] (own)
- 0349 Economic sanctions and embargoes in later ages. [A6 S] (own)
- 0350 Slave trade as a dark chapter that can end through abolition movements. [L M] (own)
- 0351 Plantation economies in colonies. [A4 M] (own)
- 0352 Gold and silver inflows from colonies causing inflation at home. [A4 S] (own)
- 0353 Resource curse: oil-rich states with weak institutions. [A6 S] (own)
- 0354 Treasury history graph per civ. [M6 S cheap] (own)
- 0355 Wealth flows from conquered to conqueror for a few decades. [M4 S] (own)
- 0356 Economic depressions that raise revolt odds. [A5 S] (TUR)
- 0357 Trade route events: caravan lost, rich cargo arrives. [L S] (own)
- 0358 War exhaustion that grows with spending. [M4 S] (own)
- 0359 Barter in the tribal age, coins later, paper money after banking. [L S] (own)
- 0360 Market towns that grow faster where routes meet. [L S] (own)
- 0361 Agent-based trade experiment kept as an optional mode for later. [L XL] (Historia (yetty123))
- 0362 Seasonal fairs in market towns that boost trade for a year. [L S cheap] (genre: medieval fairs, own)
- 0363 Coin hoards buried in wars, found by later civs as archaeology events. [L S] (own)
- 0364 Price of grain as one tracked number per civ, shown on a graph. [L S cheap] (Turchin Secular Cycles)

#### 9. Technology and knowledge

> Sources: VISION.md disparity model (catch-up, different tech paths, military frontiers), Turchin 2013 (military tech spreads from the steppe edge), Unciv (tech trees and eras as data files), Worlds: History Simulator (moddable discoveries), CIV_IDEAS (knowledge loss, techs with downsides, tiered progression, IdeaBox "books transfer tech" 88 votes), Seshat and the Wikipedia invention timeline for ordering.

- 0365 Tech as a set of discoveries per civ, not a global tree you buy. [M4 M] (WHS)
- 0366 Discovery chance depends on population, contacts, stability and prerequisites. [M4 S] (own)
- 0367 Tech spreads along contact links at a rate set by trade volume. [M4 S docs] (CIV_IDEAS)
- 0368 Catch-up bonus: a tech known by a neighbor is far cheaper. [M4 S docs] (VISION.md)
- 0369 Military techs spread outward from steppe frontiers. [M4 S] (TUR)
- 0370 Ultrasocial traits (costly institutions) that spread like techs and keep big states together. [M4 M] (TUR)
- 0371 Tech paths diverge by environment: sailing for coasts, horse riding for plains. [M4 S docs] (VISION.md)
- 0372 Knowledge loss when a state collapses or its cities are sacked. [M4 S docs] (CIV_IDEAS)
- 0373 Libraries and archives as holders of knowledge that can burn. [L S] (WB 88)
- 0374 Rediscovery of lost tech through contact or ruins. [L S docs] (VISION.md dark ages)
- 0375 Tech with downsides: writing creates a scribe elite, gunpowder ends castles. [L S docs] (CIV_IDEAS)
- 0376 Tech level map mode. [M6 S cheap] (WHS, CIV_IDEAS)
- 0377 Tech timeline per civ in the civ panel. [M6 S cheap] (own)
- 0378 First-discovery records: "first to smelt iron" goes into the hall of fame. [M6 S cheap] (own)
- 0379 Simultaneous invention in unconnected regions is allowed and logged as such. [M5 S] (own)
- 0380 Inventor great people tied to specific breakthroughs. [L S docs] (VISION.md great people)
- 0381 Tech secrets that a civ keeps (silk-like) until stolen or spread. [L S] (own)
- 0382 Industrial espionage in later ages. [A5 S] (own)
- 0383 Universities and academies as knowledge sites. [L S] (WB academy 997)
- 0384 Printing makes knowledge loss much rarer. [L S] (own)
- 0385 Literacy speeds discovery. [L S] (own)
- 0386 Religious opposition can slow certain discoveries. [L S] (own)
- 0387 Tech eras per civ instead of a global age bar. [M5 S docs] (improvements review)
- 0388 Age milestones per civ: Bronze, Iron, Classical, Feudal. [M5 S] (own)
- 0389 Metallurgy chain copper, bronze, iron, steel that depends on local ores. [L M] (own)
- 0390 Tin trade: bronze needs tin that only some regions have. [L S] (own)
- 0391 Agriculture techs that raise carrying capacity: plough, crop rotation, irrigation. [M4 S] (own)
- 0392 Horse techs: riding, chariot, stirrup. [L S] (TUR)
- 0393 Naval techs: rafts, coastal boats, galleys, ocean ships. [A4 S] (own)
- 0394 Writing systems invented once or a few times and spread. [L S] (own)
- 0395 Writing types: pictographic, syllabic, alphabetic, as culture flavor. [L S] (own)
- 0396 Numbers and calendars as scholarly techs. [L S] (own)
- 0397 Medicine techs lower plague deaths. [L S] (own)
- 0398 Tech diffusion speed graph. [L S] (own)
- 0399 Tech stagnation detector: a civ with no new tech in 200 years gets a log line. [M5 S cheap] (own)
- 0400 Technology gap between top and bottom civs as a stat. [M6 S cheap docs] (VISION.md)
- 0401 Contact shock strength scales with the tech gap. [L S docs] (VISION.md)
- 0402 Tech shown on the map through sprites (bronze age units, iron age units). [L M] (own)
- 0403 Tech ordering checked against Seshat sequences in a test. [L S] (Seshat)
- 0404 Paths that lock out others for a time (horse culture vs farming culture). [L S] (own)
- 0405 Mid-run tech diffusion barrier: deserts and oceans slow spread. [M4 S docs] (VISION.md map shape)
- 0406 Translation of texts between cultures speeds spread. [L S] (own)
- 0407 Tech stolen in conquest. [M4 S] (own)
- 0408 Discovery events written as a chronicle line with the place. [M5 S cheap] (own)
- 0409 Tech prerequisite graph export for the docs. [L S cheap] (own)
- 0410 Gunpowder arrives through contact more often than invention. [L S] (own)
- 0411 Steam power needs coal and a tech base, so only a few regions get it first. [A5 S docs] (VISION.md resources)
- 0412 Electricity, radio, computing as later-age tiers. [A6 M docs] (VISION.md)
- 0413 Rocketry and space techs. [A8 M docs] (VISION.md)
- 0414 Each tech has a one-line description for tooltips. [M4 S cheap] (own)
- 0415 Tech that makes a building sprite change, so the age shows on the map. [M5 S docs] (VISION.md visible ages)

#### 10. Culture, language, names and art

> Sources: Azgaar (culture spread, Markov name bases), zompist gen and SCA² (phonology and sound change), WALS weights, Axelrod 1997 (similarity copying), CK3 cultures (ethos, heritage, traditions, hybrids), the yemmlie CK2 history generator mod (cultures change language, religion, ideals and laws as they spread), Ultima Ratio Regum (culture drives behavior), WorldBox IdeaBox (festivals 528), Worlds: History Simulator (planned art, customs, sports).

- 0416 Each culture gets its own phonology generated from the seed. [M3 M] (zompist gen)
- 0417 Names of people, cities and rivers built from that phonology. [M3 M] (AZ, zompist)
- 0418 Sound changes applied when a culture splits so daughter languages look related. [L M] (SCA²)
- 0419 Language family tree view. [L M docs] (petgraph idea in VISION.md)
- 0420 Old place names linger on later maps with the new culture's spelling. [L S docs] (VISION.md)
- 0421 Culture traits as a small vector (martial, mercantile, pious, egalitarian, seafaring, nomadic). [M3 S] (URR, CK3)
- 0422 Traits change behavior: martial cultures start more wars. [M3 S] (URR)
- 0423 Traits earned from history: centuries of war make a culture martial. [M4 S docs] (CIV_IDEAS)
- 0424 Axelrod drift: neighbors copy traits more when already similar. [L S] (Axelrod)
- 0425 Cultural borders with sharp edges where drift stops. [L S] (Axelrod)
- 0426 Hybrid cultures born in long-mixed regions. [L M] (CK3)
- 0427 Culture splits when a group is cut off for long enough. [L S] (WHS)
- 0428 Culture map mode. [M6 S cheap] (WHS, CIV_IDEAS)
- 0429 Culture names that echo their language. [M3 S cheap] (own)
- 0430 Flags generated from culture motifs and colors, inside the palette. [M5 M] (YEM)
- 0431 Flags change on revolutions and unions but keep a motif. [L S docs] (VISION.md)
- 0432 Coats of arms for dynasties, pixel 16x16. [L S] (own)
- 0433 Festivals per culture, logged on good years. [L S] (WB 528)
- 0434 Art styles per culture as sprite palettes for monuments. [L S] (own)
- 0435 Epic poems: the chronicle names a famous work about a great event. [L S] (own)
- 0436 Ideals and laws carried by cultures as they spread. [L S] (YEM)
- 0437 Food culture as flavor text per culture. [L S cheap] (own)
- 0438 Clothing color per culture for tiny unit sprites. [L S] (own)
- 0439 Music style per culture for the soundtrack. [L M] (WHS procedural music)
- 0440 Cultural golden ages raise art and wonder output. [L S docs] (VISION.md)
- 0441 Cultural prestige score that pulls neighbors to copy. [L S] (own)
- 0442 Lingua franca: a trade language that spreads beyond its culture. [L S] (own)
- 0443 Script spread with religion. [L S] (own)
- 0444 Loanwords: a language takes words from a dominant neighbor. [L S] (own)
- 0445 Place names translated by conquerors ("Red Hill" becomes "Kizil Tepe"). [L M] (own)
- 0446 Name bases weighted by WALS so phonologies look human. [L S] (WALS)
- 0447 Cultural taboos that block certain actions (no horse eating, no sea travel). [L S] (URR)
- 0448 Coming-of-age and burial customs as flavor. [L S cheap] (own)
- 0449 Cultural memory of an old empire: "heirs of the Vael" identity. [L S] (own)
- 0450 Revival movements that bring back an old culture's name. [L S] (own)
- 0451 Culture extinction logged with its last region. [M5 S cheap] (own)
- 0452 Culture age shown in the culture panel. [L S cheap] (own)
- 0453 Multicultural empires get tolerance or oppression policies. [L S] (own)
- 0454 Oppression raises revolt odds, tolerance lowers integration speed. [L S] (V3)
- 0455 Language map mode. [L S cheap] (own)
- 0456 Pronounceability filter for generated names. [M3 S cheap] (own)
- 0457 Name banks per culture for 100 rulers so names repeat like real dynasties (Louis I to XVIII). [M4 S] (own)
- 0458 Regnal numbers. [M4 S cheap] (own)
- 0459 Mythic founder of each culture, written at its birth. [L S] (own)
- 0460 Culture split creates a schism event with a cause. [L S] (own)
- 0461 Sports and games as culture flavor. [L S] (WHS)
- 0462 Cultural exchange events along trade routes. [L S] (own)
- 0463 Writing preserved in ruins can be read by later civs. [L S docs] (VISION.md archaeology)
- 0464 Culture tree view showing splits over time like a phylogeny. [L M] (own)
- 0465 Naming conventions: patronymics, clan names, place names. [L S] (own)
- 0466 Respect the rule never to swap a civ's identity in one step. [M3 S docs] (CIV_IDEAS)
- 0467 Proverbs per culture generated from templates, shown in the culture panel. [L S] (own)
- 0468 Architecture revival: a culture copies the style of an old empire it admires. [L S] (own)
- 0469 Cultural mascots: an animal symbol per culture used on flags and banners. [L S cheap] (own)

#### 11. Religion, myth and ideas

> Sources: CIV_IDEAS ("religion as a virus", faiths born in hard times, schisms), Jansson 2026 survey (SIR-style spread, conformity), Ultima Ratio Regum religion generator (gods, festivals, eschatology, attitudes to other faiths), genworldvoronoi (folk and organized religions), Database of Religious History (realistic belief combinations), Worlds: History Simulator (planned cults and religions).

- 0470 Folk religions born with each culture, organized faiths born later in cities. [L S] (genworldvoronoi)
- 0471 Faith spreads along contact links with an SIR-style model. [L M] (Jansson)
- 0472 New faiths more likely in famine, plague or conquest. [L S docs] (CIV_IDEAS)
- 0473 Prophets as great people who found faiths. [L S docs] (VISION.md)
- 0474 Generated pantheons: number of gods, main god's domain. [L M] (URR)
- 0475 Doctrines as a small vector (proselytizing, pacifist, ascetic, warlike, syncretic). [L S] (URR)
- 0476 Afterlife and end-of-world beliefs as flavor that also nudge behavior. [L S] (URR)
- 0477 Attitude to other faiths: tolerant, rival, hostile. [L S] (URR)
- 0478 Schisms with a cause and a sect name. [L S docs] (CIV_IDEAS)
- 0479 Holy cities and pilgrimage sites. [L S] (own)
- 0480 Holy wars over holy cities. [L S docs] (VISION.md)
- 0481 State faith chosen by the ruler, with conversion pressure on regions. [L S docs] (CIV_IDEAS)
- 0482 Religious minorities that can rebel or flee. [L S] (own)
- 0483 Syncretism: two faiths blend where they meet. [L M] (own)
- 0484 Faiths die out when their last region converts. [L S cheap] (own)
- 0485 Religion map mode. [L S cheap] (own)
- 0486 Religious orders: monks, warrior orders, missionaries. [L S] (own)
- 0487 Temples and cathedrals as visible buildings. [L S] (own)
- 0488 Priestly class power vs ruler power. [L S] (own)
- 0489 Religious reform movements in rich, literate eras. [L S] (own)
- 0490 Secularism in later ages. [A6 S] (own)
- 0491 Ideologies as faith-like ideas in modern ages (liberal, socialist, nationalist). [A5 M] (own)
- 0492 Myths that grow from real events and change in retelling. [L M docs] (VISION.md)
- 0493 Sacred texts written in golden ages. [L S] (own)
- 0494 Heresy trials and persecutions logged. [L S] (own)
- 0495 Religious tolerance edicts by rulers. [L S] (own)
- 0496 Faith founder's birthplace remembered. [L S cheap] (own)
- 0497 Relics as artifacts that can be stolen in wars. [L S] (DF artifacts)
- 0498 Sacred animals and places protected by the faith. [L S] (own)
- 0499 Religious calendars and festivals. [L S cheap] (own)
- 0500 Miracles recorded in chronicles of devout civs, flavor only. [L S] (own)
- 0501 Apocalyptic movements in crises. [L S] (own)
- 0502 Missionary spread kept slow, never spammy. [L S docs] (CIV_IDEAS)
- 0503 Religious victory deliberately left out. [L S docs] (CIV_IDEAS)
- 0504 Conversion events named for the ruler who converted. [L S] (own)
- 0505 Ancestor worship cultures remember dynasties longer. [L S] (own)
- 0506 Shamans in tribal cultures as the first religious figures. [M2 S] (own)
- 0507 Faith tree view showing splits and blends. [L M] (own)
- 0508 Religious leaders (high priests, popes) as characters. [L S] (own)
- 0509 Excommunication and religious sanctions on rulers. [L S] (own)
- 0510 Divine right legitimacy bonus for rulers of the state faith. [L S] (own)
- 0511 Religious wars weaken both sides more than ordinary wars. [L S] (own)
- 0512 Temple wealth that tempts raiders. [L S] (own)
- 0513 Philosophy schools that spread like faiths among elites. [L S] (own)

#### 12. Politics, government, law and administration

> Sources: WorldBox IdeaBox (government types 749, kingdom laws 601, factions and vassals 856, better rebellions 1.5K, rebel villages joining other kingdoms 1.1K, guards for leaders 1.5K, crime 1.1K), the WorldBox Statecraft proposal, Turchin structural-demographic theory, CK3 dev diary 17 (governments and laws), Songs of Syx (admin points), EU5 control by distance (via CIV_IDEAS).

- 0514 Government stage from size and age: band, chiefdom, kingdom, empire. [M3 S docs] (CIV_IDEAS)
- 0515 Government types with their own failure modes: monarchy, republic, theocracy, tribal confederation. [L M] (VISION.md, WB 749)
- 0516 Laws as a few switches per civ: succession, land, religion, military service. [L M] (WB 601)
- 0517 Laws change after crises with a logged reason. [L S] (own)
- 0518 Administration capacity that limits how much a civ can hold. [M4 S] (SoS admin points)
- 0519 Loyalty per region from distance and cultural difference. [M4 S docs] (CIV_IDEAS)
- 0520 Legitimacy per ruler from succession, victories and faith. [M4 S] (TUR)
- 0521 Elite overproduction triggers infighting. [M4 S] **STORY FIRST.** (TUR)
- 0522 Factions inside a civ: nobles, clergy, merchants, army. [L M] (WB 856)
- 0523 Factions can force law changes or depose rulers. [L S] (own)
- 0524 Civil wars with two named sides. [M4 M docs] (CIV_IDEAS)
- 0525 Rebel regions can join a neighbor instead of forming a state. [M4 S] (WB 1.1K)
- 0526 Peasant revolts that burn but rarely win. [M4 S] (own)
- 0527 Coups by generals. [L S] (own)
- 0528 Assassinations of rulers. [L S] (own)
- 0529 Royal guards that lower assassination odds. [L S] (WB 1.5K)
- 0530 Crime and banditry rising in weak states. [L S] (WB crime 1.1K)
- 0531 Bandit kingdoms forming from banditry in lawless regions. [L S] (DF)
- 0532 Provinces with governors who can rebel. [L M] (own)
- 0533 Vassal states with loyalty and tribute. [M4 M docs] (CIV_IDEAS)
- 0534 Puppet states from peace terms. [M3 S] (WB 3.5K)
- 0535 Federations and leagues of small states. [L M docs] (VISION.md)
- 0536 Republics that elect leaders, with term lengths. [L S] (own)
- 0537 Elections as events in republics, logged with winners. [L S] (own)
- 0538 Theocracies ruled by high priests. [L S] (own)
- 0539 Councils of elders in tribal states. [M3 S] (own)
- 0540 Courts and law codes named after rulers ("the Code of Aren"). [L S] (own)
- 0541 Corruption that grows with age of the state. [L S] (own)
- 0542 Reform events that reset corruption and give a second wind. [L S] (own)
- 0543 Taxation policy: light or heavy, with unrest effects. [L S] (own)
- 0544 Bureaucracy tech that raises admin capacity. [L S] (own)
- 0545 Interregnum periods after a ruler's death. [M4 S] (own)
- 0546 Regencies for child rulers. [L S] (CK3)
- 0547 Exile governments that claim a lost homeland. [L S docs] (CIV_IDEAS)
- 0548 Separatist movements in distant provinces. [M4 S] **STORY FIRST.** (own)
- 0549 Independence wars of colonies. [A4 M docs] (VISION.md)
- 0550 Constitution events that limit monarchs. [A5 S] (own)
- 0551 Absolutism vs feudalism as a state-shape axis. [L S] (own)
- 0552 Political map mode coloring by government type. [L S cheap] (own)
- 0553 Stability score per civ shown as a bar. [M6 S cheap] (own)
- 0554 Policy drift: civs slowly change laws toward what their culture favors. [L S] (own)
- 0555 State propaganda raising legitimacy in later ages. [A6 S] (own)
- 0556 Revolutions that change the flag and name with a logged reason. [L S docs] (VISION.md)
- 0557 Restoration of old monarchies after revolutions fail. [L S] (own)
- 0558 Kingdom mode: watch one civ's politics in detail. [L M] (WB 722)
- 0559 Political speeches or proclamations written as chronicle quotes. [L S] (own)
- 0560 Overreach strain formula documented in contracts. [M4 S cheap] (own)
- 0561 Census and tax registers as admin tech. [L S] (own)
- 0562 Sanctuary cities and asylum laws. [L S] (own)
- 0563 Martial law during wars. [L S] (own)
- 0564 Succession law changes logged with the crisis that caused them. [L S] (own)
- 0565 Senates in republics that can veto wars. [L S] (genre: Imperator, own)
- 0566 Tax revolts named after the tax that caused them. [L S] (own)

#### 13. Characters, rulers and dynasties

> Sources: CK3 dev diary 0 (characters as the story engine), Old World designer notes (mortal rulers fix "Eternal China Syndrome", grudges pass to heirs), Dwarf Fortress world activities (marriages, births, deaths, noble positions, succession disputes, usurpations), WorldBox IdeaBox (heroes 2.2K, graves for favorites 710), Ultima Ratio Regum (only a few hundred key actors fully simulated), ShiJbey/neighborly (agent-based settlement sim built for narrative).

- 0567 One ruler per civ with age, two or three traits and an heir. [M4 M] **STORY FIRST.** (CIV_IDEAS, OW)
- 0568 Rulers age and die of old age, illness, battle or murder. [M4 S] **STORY FIRST.** (DF)
- 0569 Succession crises: weak heir, disputed claim, partition. [M4 S docs] **STORY FIRST.** (CIV_IDEAS)
- 0570 Royal marriages that can merge realms. [L M docs] (VISION.md)
- 0571 Dynasties with founders, branches and extinctions. [L M] (CK3)
- 0572 Dynasty tree view. [L M] (CK3)
- 0573 Dynasty prestige over generations. [L S] (CK3)
- 0574 Great generals as characters who win named battles. [L S docs] **STORY FIRST.** (VISION.md great people)
- 0575 Heroes: famous fighters who become legends. [L S] **STORY FIRST.** (WB 2.2K)
- 0576 Ruler portraits as 16x16 pixel busts built from parts. [L M] (own)
- 0577 Ruler traits drive decisions: ambitious, cautious, cruel, pious. [M4 S] **STORY FIRST.** (CK3)
- 0578 Ruler reign length stats. [M6 S cheap] (own)
- 0579 Graves and tombs for famous rulers as map sites. [L S] (WB 710)
- 0580 Royal tombs looted by later civs. [L S] (own)
- 0581 Usurpers and pretenders. [M4 S] **STORY FIRST.** (DF)
- 0582 Illegitimate heirs who cause disputes. [L S] (DF)
- 0583 Queens and empresses by culture norms. [L S] (CK3)
- 0584 Child rulers with regents. [L S] (CK3)
- 0585 Ruler nicknames earned by deeds. [M4 S cheap] **STORY FIRST.** (CK3)
- 0586 Friendships between rulers that make alliances more likely. [L S] (own)
- 0587 Court figures: chancellor, marshal, high priest, as names only. [L S] (own)
- 0588 Exiled princes who return with foreign armies. [L S] **STORY FIRST.** (own)
- 0589 Dynastic claims on foreign thrones. [L S] (CK3)
- 0590 Personal unions. [L S] (own)
- 0591 Hostages exchanged in treaties. [L S] (own)
- 0592 Kingmakers: powerful nobles who choose rulers. [L S] (own)
- 0593 Assassination plots logged when they succeed. [L S] (own)
- 0594 Madness and sickness of rulers as traits. [L S] (CK3)
- 0595 Character importance ranking so only key actors are fully simulated. [L S] **STORY FIRST.** (URR)
- 0596 Famous last words in the chronicle. [L S cheap] (own)
- 0597 Biography panel for each ruler. [M6 S] **STORY FIRST.** (own)
- 0598 Prophets, poets, inventors and explorers as great people. [L S docs] (VISION.md)
- 0599 Explorers who find new lands in the age of sail. [A4 S] (own)
- 0600 Character age shown in years. [M4 S cheap] (own)
- 0601 Heirs educated by culture norms, affecting traits. [L S] (CK3)
- 0602 Dynastic decline: later rulers more likely weak. [L S] (own)
- 0603 Founder bonus: a new dynasty starts with high legitimacy. [L S] (own)
- 0604 Famous couples and family feuds. [L S] (own)
- 0605 Generals who turn on their rulers after victories. [L S] (own)
- 0606 Characters can flee to other courts. [L S] (own)
- 0607 Character memory of slights that drives later choices. [L S docs] (VISION.md memory)
- 0608 Life events: births, marriages, deaths in a per-dynasty log. [L S] (DF)
- 0609 Statues of great rulers in capitals. [L S] (own)
- 0610 Character count cap with lightweight records for everyone else. [L S] (URR)
- 0611 Agent framework for narrative settlement sims as a reference for character rules. [L S] (neighborly)
- 0612 Follow a dynasty camera mode. [L S docs] **STORY FIRST.** (VISION.md)
- 0613 Genealogy export as text. [L S cheap] (own)
- 0614 Dynasty extinction events with cause. [L S] (own)
- 0615 Last ruler of a fallen state remembered as "the Last King". [M5 S cheap] (own)
- 0616 Long-lived rulers get a "golden reign" check. [L S] (own)
- 0617 Rulers' deathbed divisions of the realm in partition cultures. [L S] (genre: CK3 partition)
- 0618 Dynasty mottos generated at founding. [L S cheap] (own)

#### 14. War and the military

> Sources: WorldBox IdeaBox (war goals 1.7K, military update 1.9K, cavalry and mounts 2.8K, battle formations 578, sea update 3K), Dwarf Fortress world activities (armies invade, harass, reclaim; sites conquered, liberated, destroyed), Turchin (military tech from the steppe), GUARD replication (random targets beat "attack the weakest"), CIV_IDEAS (abstract armies, named battles), Songs of Syx (army divisions visible per region).

- 0619 Wars start with a goal: border, claim, grudge, famine raid, holy war. [M3 M] (WB 1.7K)
- 0620 Peace terms: cede regions, vassalage, tribute, white peace. [M3 M] (WB 3.5K)
- 0621 Armies as abstract strength per front. [M3 M docs] (CIV_IDEAS)
- 0622 Army markers (8x8) moving region to region. [M3 S] (CIV_IDEAS, SoS)
- 0623 Army size shown as a number badge on the marker. [M6 S cheap] (own)
- 0624 Supply and attrition that rise with distance from home. [L S] (own)
- 0625 Winter campaigning penalties. [L S] (own)
- 0626 Sieges that take years and leave the city damaged. [L M] (DF)
- 0627 Siege camps drawn around besieged cities. [L S] (own)
- 0628 Named battles with a winner, losses and a place. [M5 S docs] (CIV_IDEAS)
- 0629 Decisive battle of each war marked on the map with a crossed-swords icon. [M5 S cheap] (own)
- 0630 Battlefield sites remembered as places ("the Field of Ash"). [L S] (own)
- 0631 War score that decides when peace comes. [M3 S] (own)
- 0632 War exhaustion forcing peace. [M3 S] (own)
- 0633 Random-ish target choice, not always the weakest. [M3 S] (GUARD)
- 0634 Military tech eras: spears, bronze, iron, cavalry, gunpowder, rifles, tanks, drones. [L M docs] (VISION.md)
- 0635 Cavalry only where horses exist. [L S] (WB 2.8K)
- 0636 Chariot age before cavalry. [L S] (own)
- 0637 Navies for coastal powers. [A4 M] (WB 3K)
- 0638 Naval battles as events. [A4 S] (own)
- 0639 Raids that loot without conquering. [M4 S] (DF)
- 0640 Pillaged regions lose population and buildings. [M4 S] (own)
- 0641 Mercenary companies that sell service and turn on unpaid masters. [L M] (own)
- 0642 Levy armies vs standing armies by government. [L S] (CK3)
- 0643 Military reforms after defeats. [L S] (own)
- 0644 Fortresses that slow invaders. [L S] (khalidibnwalid map-generator)
- 0645 Terrain defense bonus: mountains and rivers. [M3 S] (khalidibnwalid map-generator)
- 0646 Occupation of regions before formal annexation. [M3 S] (own)
- 0647 Occupation map mode. [M6 S cheap docs] (CIV_IDEAS)
- 0648 Guerrilla resistance in occupied regions. [L S] (own)
- 0649 Scorched earth retreats. [L S] (own)
- 0650 Atrocities and massacres logged plainly, without glorifying. [L S] (own)
- 0651 War memorials in capitals after big wars. [L S] (own)
- 0652 War names generated from places or causes ("the Salt War"). [M5 S cheap docs] (CIV_IDEAS)
- 0653 Formations shown only as flavor in battle animations. [L S] (WB 578)
- 0654 Unit sprites per age and culture at close zoom. [L M] (WB military update 1.9K)
- 0655 Battle animation: two markers clash with a 3-frame dust cloud. [L S cheap] (own)
- 0656 Steppe nomad hordes as a special army type. [M4 S] (TUR)
- 0657 Conquest elite: the winners rule but stay a minority. [L S] (own)
- 0658 Wars can spread to allies. [L S] (own)
- 0659 Multi-front wars split army strength. [L S] (own)
- 0660 Civil war armies split from the old army. [M4 S] (own)
- 0661 Rebel armies spawn in revolting regions. [M4 S] (own)
- 0662 Arms races between rival neighbors. [L S] (own)
- 0663 Ceasefires that break. [L S] (own)
- 0664 Truce periods after peace that discourage new wars. [M3 S] (own)
- 0665 Borders after war redrawn in steps, not a single snap. [M3 S] (own)
- 0666 Military map mode: army strength by civ. [M6 S cheap] (own)
- 0667 Colonial wars far from home. [A4 M docs] (VISION.md)
- 0668 Drone and missile wars late in the run. [A7 M docs] (VISION.md)
- 0669 Military parades in golden ages, flavor. [L S] (own)
- 0670 Conscription in later ages. [A5 S] (own)
- 0671 Military spending share of the treasury. [L S] (own)
- 0672 Battle result driven by strength, tech, terrain, morale and a seeded roll. [M3 S] (own)
- 0673 Morale that breaks armies before they are wiped out. [L S] (own)
- 0674 Defenders get a home bonus. [M3 S cheap] (own)
- 0675 War weariness graph. [L S cheap] (own)
- 0676 Sea invasions need naval tech. [A4 S] (own)
- 0677 War aims can grow mid-war if one side is winning big. [L S] (genre: EU4)
- 0678 Siege outcomes: storm, starve, betrayal from within, relief army. [L S] (genre: Total War, own)
- 0679 Famous last stands at forts get their own legend entry. [L S] (own)

#### 15. Diplomacy and relations

> Sources: WorldBox IdeaBox (fog of war for AI 1.9K, peace conferences and puppets 3.5K), EU4 coalitions via ACOUP and the Paradox "stopping the snowball" thread (in CIV_IDEAS), Old World (grudges to heirs), Victoria 3 dev diary 59 (AI boldness trait), Worlds: History Simulator (planned treaties and alliances), Nick Peters-Luciani's generator (civs form unions by personality).

- 0680 Known-civs set: civs only deal with those they have met. [M3 S] (WB 1.9K)
- 0681 First contact events. [M3 S cheap docs] (CIV_IDEAS)
- 0682 Opinion score between each pair of known civs. [M3 S] (own)
- 0683 Opinion memory that fades slowly. [M4 S docs] (VISION.md memory)
- 0684 Grudges that pass to heirs. [M4 S] (OW)
- 0685 Treaties with terms and durations. [L M] (WHS)
- 0686 Broken treaties remembered for centuries. [L S docs] (VISION.md)
- 0687 Alliances against a rising power, only among threatened neighbors. [L M docs] (CIV_IDEAS)
- 0688 Non-aggression pacts. [L S] (own)
- 0689 Marriage alliances. [L S docs] (VISION.md)
- 0690 Trade agreements. [L S] (own)
- 0691 Tribute deals to avoid war. [L S] (own)
- 0692 Unions between civs of shared culture or faith. [L S] (Nick Peters-Luciani)
- 0693 Civ temperament (boldness) that stays consistent. [M3 S] (V3 dev diary 59)
- 0694 Diplomatic map mode: allies, rivals, vassals. [M6 S cheap docs] (CIV_IDEAS)
- 0695 Relations graph view. [L M] (own)
- 0696 Envoys and embassies as events. [L S] (own)
- 0697 Diplomatic insults logged as war causes. [L S] (own)
- 0698 Peace conferences after big wars that redraw several borders at once. [L M] (WB 3.5K)
- 0699 Spheres of influence in later ages. [A5 M] (own)
- 0700 Cold wars between two blocs. [A6 M docs] **CONFLICT:** VISION.md cut superpowers and cold wars until modern politics work. (VISION.md)
- 0701 International bodies (leagues, councils) in modern ages. [A6 M] (own)
- 0702 Neutral states that stay out of wars. [L S] (own)
- 0703 Buffer states between rivals. [L S] (own)
- 0704 Guarantees of independence. [L S] (own)
- 0705 Rival pairs that flare up again and again. [L S] **STORY FIRST.** (own)
- 0706 Ancient enemies list in the civ panel. [M6 S cheap] (own)
- 0707 Diplomatic reputation per civ (trustworthy, treacherous). [L S] (own)
- 0708 Gifts between rulers. [L S cheap] (own)
- 0709 Hostage diplomacy. [L S] (own)
- 0710 Refusal of passage for armies. [L S] (own)
- 0711 Exile courts hosted by rivals. [L S] (own)
- 0712 Coalition breakup when the threat fades. [L S] (own)
- 0713 Diplomatic events ranked by importance so minor ones stay out of the log. [M5 S] (own)
- 0714 Alliance webs that drag small wars into big ones. [A6 S] (own)
- 0715 Shared enemies bring rivals together. [L S] (own)
- 0716 Diplomacy text written in the culture's style. [L S] (own)
- 0717 Contact level steps: rumor, contact, trade, embassy. [L S] (own)
- 0718 Civs that never meet are possible and logged in the hall of fame. [M6 S cheap] (own)
- 0719 Relations history graph between two civs. [L S] (own)
- 0720 Border friction score from shared border length and culture difference. [M3 S] **STORY FIRST.** (own)
- 0721 Ultimatums before wars, accepted or refused. [L S] (own)
- 0722 Royal visits between allied rulers as flavor events. [L S cheap] (own)

#### 16. Migration, nomads and frontiers

> Sources: WorldBox IdeaBox (nomads 842), ftomassetti/civs (bands migrate toward better land, nomadic to sedentary shift), Turchin (steppe frontier), Dwarf Fortress (armies and groups move across the world map), CIV_IDEAS (nomad waves, migrations mix cultures), Worlds: History Simulator (humanity spreads from one origin).

- 0723 Humanity starts from one or a few origin points and spreads. [M2 S] (WHS)
- 0724 Bands migrate toward better land. [M2 S] (CIVS)
- 0725 Nomads as their own kind of society with herds and no fixed cities. [M2 M] (WB 842)
- 0726 Nomad confederations that rise under a strong leader and fall after that leader dies. [M4 M] (TUR)
- 0727 Nomad conquest of settled states, then assimilation into them. [L M] (own)
- 0728 Migration waves after famine or war. [M4 S docs] (CIV_IDEAS)
- 0729 Migrations drawn as streams of small dots across the map. [L S] (own)
- 0730 Migrants bring their culture and mix it in. [L S docs] (CIV_IDEAS)
- 0731 Frontier settlers push into empty land. [M2 S] (own)
- 0732 Colonists sent overseas in the age of sail. [A4 M docs] (VISION.md)
- 0733 Forced deportations by empires. [L S] (own)
- 0734 Exiles founding new states far away. [L S] (own)
- 0735 Pastoral transhumance between summer and winter grounds. [L S] (own)
- 0736 Island hopping by sea peoples in the tribal age. [M2 S] (own)
- 0737 Sea peoples raiding coasts in crisis eras. [L S] (own)
- 0738 Migration cause logged. [M4 S cheap docs] (CIV_IDEAS)
- 0739 Migration map mode showing recent flows. [L S] (own)
- 0740 Frontier zones where no state has firm control. [M3 S docs] (CIV_IDEAS)
- 0741 Independent tribes holding the edges of empires. [M3 S docs] (CIV_IDEAS)
- 0742 Barbarian label used by empires in their own chronicles. [L S docs] (VISION.md one-sided histories)
- 0743 Nomads settling down when they take farmland. [L S] (CIVS)
- 0744 Refugee camps near borders. [L S] (own)
- 0745 Pilgrim flows to holy cities. [L S] (own)
- 0746 Gold rush and land rush migrations. [A5 S] (own)
- 0747 Urban migration in industrial ages. [A5 S] (own)
- 0748 Great migrations named by the chronicle ("the Long Walk of the Teru"). [M5 S] (own)
- 0749 Migration routes remembered and reused. [L S] (own)
- 0750 Population pressure as the main push factor. [M4 S] (own)
- 0751 Migration test: a seed where a famine causes at least one migration. [M4 S cheap] (own)

#### 17. Disease, disasters and collapse

> Sources: CIV_IDEAS (plague over contact links, conditions-based disasters, cause-shaped collapse from Rhye's and Fall and Dawn of Civilization), EU5 plague through trade, VISION.md (contact shock, disasters, dark ages), Worlds: History Simulator (planned eruptions and earthquakes), WorldBox IdeaBox (quarantine 505), Dwarf Fortress (forgotten beasts ransack sites; here kept realistic).

- 0752 Plague spreads along contact links and hits crowded cities hardest. [M4 S] (EU5, CIV_IDEAS)
- 0753 Each plague gets a name and a spread map. [M5 S] (own)
- 0754 Immunity after exposure. [L S docs] (VISION.md contact shock)
- 0755 Virgin-soil epidemics when isolated peoples meet outsiders. [L M docs] (VISION.md)
- 0756 Endemic diseases in hot wetlands. [L S] (own)
- 0757 Quarantine and border closing in plagues. [L S] (WB 505)
- 0758 Plague doctors and hospitals as later techs. [L S] (own)
- 0759 Pandemics in modern ages spread by air travel. [A6 S] (own)
- 0760 Volcanic eruptions on plate edges. [L S] (WHS)
- 0761 Earthquakes that damage cities. [L S] (WHS)
- 0762 Tsunamis on coasts after quakes. [L S docs] (VISION.md)
- 0763 Floods. [M4 S] (own)
- 0764 Locust swarms in dry regions. [L S] (own)
- 0765 Wildfires in dry forests. [L S] (own)
- 0766 Famine from drought, war or blight. [M4 S docs] (VISION.md)
- 0767 Collapse shaped by cause: treasury, war, succession, famine. [M4 M docs] (CIV_IDEAS)
- 0768 Systems collapse: several neighbors fall in one generation. [L M] (own)
- 0769 Dark ages after collapse: knowledge lost, trade shrinks. [L M docs] (VISION.md)
- 0770 Recovery arc after a dark age, logged as a renaissance. [L S] (own)
- 0771 Disaster map markers that fade over time. [L S cheap] (own)
- 0772 Disaster history list per region. [L S cheap] (own)
- 0773 Disaster odds that depend on conditions, never on a timer. [M4 S docs] (CIV_IDEAS)
- 0774 Plague deaths graph. [L S cheap] (own)
- 0775 Great fire of a capital. [L S] (own)
- 0776 Crop failures across a climate band. [L S] (own)
- 0777 Mass migrations after disasters. [L S] (own)
- 0778 Disasters can trigger new faiths. [L S docs] (CIV_IDEAS)
- 0779 Ruined cities after disasters can be rebuilt or abandoned. [L S] (own)
- 0780 Meteor strike as a once-in-a-world event, odds from the seed only. [L S docs] **CONFLICT:** VISION.md cut meteors as nudges; only allowed as rare natural odds, never as a button. (VISION.md)
- 0781 Nuclear accidents and fallout zones in modern ages. [A6 S] (own)
- 0782 Industrial pollution killing rivers. [A5 S docs] (VISION.md)
- 0783 Collapse test: most seeds see at least one collapse by year 800. [M4 S cheap docs] (VISION.md M4 check)
- 0784 Collapse leaves claimants and exiles. [M4 M docs] (CIV_IDEAS)
- 0785 Successor states named after the fallen empire ("Eastern Vael"). [M4 S] (own)
- 0786 Collapse spiral warning in the civ panel when strain is high. [M6 S] **STORY FIRST.** (own)
- 0787 Rats, fleas and ship-borne spread as flavor in plague text. [L S cheap] (own)
- 0788 Medical knowledge lowers plague lethality. [L S] (own)
- 0789 Disease names generated from the place they started. [M5 S cheap] (own)
- 0790 Disaster sounds: distant rumble, cosmetic. [L S] (own)
- 0791 Famine relief from allies raises opinion. [L S] (own)
- 0792 Plague waves that return every few decades with falling death rates. [L S] (own)
- 0793 Collapse aftershocks: neighbors of a fallen empire get unrest for a generation. [L S] (own)

#### 18. Events and emergent story arcs

> Sources: Caves of Qud history paper (generate events, then rationalize causes; shared state reused), CultGame devlog (each episode shifts the odds of the next), Epitaph (history generation), RimWorld storytellers (with CIV_IDEAS warnings), Dwarf Fortress (artifacts become civ symbols, quests for artifacts), Nick Peters-Luciani (natural events outside civ control).

- 0794 Event odds shift after each event so arcs form (revenge after defeat). [M4 S] **STORY FIRST.** (CultGame)
- 0795 Event chains: famine, then revolt, then usurper, then reform. [M4 M] **STORY FIRST.** (own)
- 0796 Artifacts: famous objects (crowns, swords, books) that change hands. [L M] (DF)
- 0797 Artifact quests: civs go to war to recover a stolen relic. [L S] (DF)
- 0798 Artifacts become civ symbols. [L S] (DF)
- 0799 Prophecies written at a faith's founding that the chronicle later marks as "fulfilled" by chance. [L S] **STORY FIRST.** (QUD)
- 0800 Golden ages triggered by conditions. [L S docs] (VISION.md)
- 0801 Twin cities that rise and fall together. [L S] (own)
- 0802 Rival dynasties feuding over generations. [L S] (own)
- 0803 Lost colonies found centuries later. [A4 S] (own)
- 0804 Rediscovery of a forgotten land. [L S] (own)
- 0805 Last stand of a dying kingdom. [M5 S] **STORY FIRST.** (own)
- 0806 Underdog victories logged as legends. [M5 S] **STORY FIRST.** (own)
- 0807 Rise from rebellion to empire tracked as an arc. [M5 S] **STORY FIRST.** (WB 152)
- 0808 Event rarity tiers: common, notable, rare, legendary. [M5 S] (own)
- 0809 Natural events outside civ control: comets, eclipses as omens. [L S] (Nick Peters-Luciani)
- 0810 Omens interpreted differently by each culture. [L S] (own)
- 0811 Pacing director only nudging timing, never spawning. [L M docs] **CONFLICT:** only if M4 is dull; must never spawn events or read the camera. (CIV_IDEAS)
- 0812 Arc detector: the core tags sequences that form a story so the chronicle can name them. [L M] **STORY FIRST.** (own)
- 0813 Turning points: events that changed the leading power get a special marker. [M5 S] **STORY FIRST.** (own)
- 0814 Counterfactual note: the chronicle mentions what nearly happened ("Vael nearly fell in 412"). [L S] (own)
- 0815 Event cooldowns per civ so the same disaster does not repeat every year. [M4 S cheap] (own)
- 0816 Long peace events celebrated. [L S] (own)
- 0817 Great feasts and royal weddings as flavor. [L S cheap] (own)
- 0818 Mysteries: unexplained disappearances of colonies, logged as such. [L S] (own)
- 0819 Wonder completion events. [L S] (own)
- 0820 Event chains shown as linked cards in the event panel. [L M] (own)
- 0821 Events tied to places so clicking an event centers the map. [M6 S cheap] (own)
- 0822 Pre-written flavor event pool per age. [M5 S] (own)
- 0823 Events inherit names and traits from earlier ones (shared state). [M5 S] (QUD)
- 0824 Rumor events: far-off news arrives late and distorted. [L S] (DF news and rumors)
- 0825 Fake histories: a civ's chronicle claims victories it lost. [L M docs] (VISION.md one-sided histories)
- 0826 Rise of a nobody: a minor tribe that becomes the largest civ gets an underdog arc. [M5 S] **STORY FIRST.** (own)
- 0827 Echoes: the chronicle notes when history repeats ("as in 340, the river failed again"). [L M] (QUD shared state)
- 0828 Long-running mysteries resolved later by archaeology events. [L S] (own)

#### 19. Chronicle and storytelling

> Sources: Caves of Qud (Tracery-style replacement grammars), Dwarf Fortress Ages and Legends (era names from the world's state; fans call Legends Viewer about 70% of the fun), the Paradox hands-off "history of the world" AARs, WorldBox IdeaBox (kingdom lifespan in the fall event 689, war statistics 190, kingdom history pages 152), the yemmlie CK2 history generator mod (log window of major events), Worlds: History Simulator (planned history log viewer).

- 0829 Cause field on every event. [M5 S docs] **STORY FIRST.** (CIV_IDEAS)
- 0830 Plain-sentence event text written by the core. [M5 S docs] **STORY FIRST.** (VISION.md)
- 0831 Kingdom lifespan stated when a kingdom falls. [M5 S cheap] (WB 689)
- 0832 Century chapters: a short summary every 100 years. [M5 M] **STORY FIRST.** (Paradox AARs)
- 0833 Era names from the world's state ("Age of the Three Crowns"). [M5 S] **STORY FIRST.** (DF Ages)
- 0834 Grammar-based sentence variety so lines do not repeat. [M5 M] **STORY FIRST.** (QUD)
- 0835 Chronicle filters: by civ, by type, by importance. [M6 S] (own)
- 0836 Chronicle search. [L S] (own)
- 0837 Each civ writes its own version of events. [L M docs] (VISION.md)
- 0838 Chronicle styles per age: tribal oral, ancient annals, medieval chronicle. [L M] (own)
- 0839 Chronicler characters: "as written by Sennu of Ardath". [L S] (own)
- 0840 Chapter titles generated from the biggest event. [M5 S] **STORY FIRST.** (own)
- 0841 End-of-run book: the full chronicle exported as Markdown or HTML. [M6 S] (own)
- 0842 Hall of fame: biggest realms, longest dynasties, bloodiest wars. [M6 S docs] (CIV_IDEAS)
- 0843 Hall of shame: worst famines, cruelest rulers. [M6 S cheap] (own)
- 0844 "On this day" style random past event shown while idle. [L S cheap] (own)
- 0845 Obituaries for civs: born, peak, fall, cause, heirs. [M5 S] **STORY FIRST.** (own)
- 0846 Story-so-far panel for any civ or city. [M6 S docs] **STORY FIRST.** (VISION.md)
- 0847 Legends browser with cross-links. [L L] (DF Legends Viewer)
- 0848 War pages with sides, battles, result and dead. [M5 S] (WB 190)
- 0849 Ruler pages. [M6 S] (own)
- 0850 Place pages: everything that happened at a city or region. [L S] (own)
- 0851 Map annotations: famous events pinned on the map. [L S] (own)
- 0852 Timeline view as a horizontal band per civ. [L M] (own)
- 0853 Chronicle throttling so busy decades stay readable. [M5 S docs] (improvements review)
- 0854 Event text tested for grammar and length in Vitest. [M5 S cheap] (own)
- 0855 Template file of 200 sentence patterns for the first-age events. [M5 S cheap] (QUD)
- 0856 Sentences reuse earlier facts ("the same river where Aru fell"). [L M] (QUD)
- 0857 Quotes attributed to rulers, generated from templates. [L S] (own)
- 0858 Chronicle reading mode: big serif text, the map in the background. [L S] (own)
- 0859 Prologue text generated at world creation. [M5 S cheap] **STORY FIRST.** (own)
- 0860 Epilogue when the run ends or the watcher stops. [M6 S] (own)
- 0861 Optional LLM rewrite of chronicle text, outside the core. [L M] **CONFLICT:** breaks the no-network rule and same-seed text unless it only rephrases saved events, off by default. (CIV_IDEAS, Pax Historia)
- 0862 Chronicle in-world language names with English glosses. [L S] (own)
- 0863 Chronicle bookmarks. [L S cheap] (own)
- 0864 Copy any chronicle line as text. [M6 S cheap] (own)
- 0865 Chronicle feed tags (war, faith, plague) with small icons. [M6 S cheap] (own)
- 0866 Who-wrote-it markers for one-sided accounts. [L S docs] (VISION.md)
- 0867 "Why did this happen" button on each event that shows the cause chain. [M6 S docs] (CIV_IDEAS)
- 0868 Numbers in the chronicle rounded to feel like history ("some ten thousand"). [M5 S cheap] (own)
- 0869 Story score per run to help pick seeds worth sharing. [L S] (own)
- 0870 Annals view: one line per year for one civ. [L S] (own)
- 0871 Chronicle of a single city across 1,000 years. [L S] (own)
- 0872 Chronicle export of a single dynasty. [L S cheap] (own)
- 0873 Chronicle printed as a fake old book page in sepia for screenshots. [L S] (own)
- 0874 Chronicle sentences never contain RNG state or ids, only names. [M5 S cheap docs] (CLAUDE.md)
- 0875 Chronicle voice changes with the civ's mood: proud in golden ages, bitter in decline. [L M] (own)
- 0876 Poetic chapter epigraphs drawn from generated proverbs. [L S] (own)
- 0877 Death notices for great cities: founded, peak, fall. [M5 S cheap] (own)

#### 20. Observer tools and camera

> Sources: VISION.md watching tools (follow camera, scrubber, alerts, graphs, zoom), CIV_IDEAS (replay timelapse, pin and alerts, map modes), the Dec 19 improvements review (auto camera documentary mode), Worlds: History Simulator (planned time-lapse viewer, overlays), WorldBox IdeaBox (favorites shown as graves 710, undo button 574).

- 0878 Follow camera locked on a city, civ, army or dynasty. [M6 S docs] **STORY FIRST.** (VISION.md)
- 0879 Documentary mode: the camera moves itself to the most important event. [M6 M docs] **STORY FIRST.** (improvements review)
- 0880 Director cuts between events at watch speed, with a caption. [L M] **STORY FIRST.** (own)
- 0881 Pin up to five civs or characters and get alerts on them. [M6 S docs] **STORY FIRST.** (CIV_IDEAS)
- 0882 Favorites list that keeps dead favorites as graves with their story. [M6 S] (WB 710)
- 0883 Timeline scrubber over recorded history. [L M docs] (VISION.md)
- 0884 Border timelapse export as GIF or WebM. [L M docs] (CIV_IDEAS)
- 0885 Picture-in-picture mini-map following a second target. [L S] (own)
- 0886 Split view: two regions side by side. [L M] (own)
- 0887 Zoom levels from whole world to one city. [M6 S docs] (VISION.md)
- 0888 Minimap with civ colors. [M6 S cheap] (own)
- 0889 Region hover card: owner, culture, faith, population. [M6 S cheap] (own)
- 0890 Compare two civs side by side. [L S] (own)
- 0891 Stats graphs: population, wars per century, inequality. [L S docs] (VISION.md)
- 0892 World stats dashboard with sparklines. [L M] (own)
- 0893 Map modes: political, culture, faith, tech, terrain, population, occupation, trade, diplomacy. [M6 S docs] (CIV_IDEAS)
- 0894 Map mode hotkeys. [M6 S cheap] (own)
- 0895 Legend for each map mode. [M6 S cheap] (own)
- 0896 Spotlight mode: dim everything but one civ. [M6 S cheap] (own)
- 0897 Ghost borders: faint outline of a fallen empire's peak extent. [L S] (own)
- 0898 Peak extent map per civ. [L S] (own)
- 0899 Heatmap of wars over the whole run. [L S] (own)
- 0900 Heatmap of plague deaths. [L S cheap] (own)
- 0901 Event pins on the map that fade with age. [M6 S] (own)
- 0902 Search box for civs, cities, rulers, events. [M6 S] (own)
- 0903 Bookmarks for places. [L S cheap] (own)
- 0904 Cinematic mode that hides all UI. [M6 S cheap] (own)
- 0905 Screenshot button that adds a caption with year and place. [M6 S cheap] (own)
- 0906 Rewind to any recorded year without changing the future. [L M] (WHS time-travel)
- 0907 Branch from a past year into an alternate history. [L L docs] **CONFLICT:** VISION.md cut what-if rewind until world codes and saves are solid. (VISION.md)
- 0908 "Watch this civ's whole life" auto replay from birth to death. [L M] (own)
- 0909 Ten-second recap animation of the last century. [L M] (own)
- 0910 Notifications tray with unread count. [M6 S cheap] (own)
- 0911 Event alerts with a "go there" button. [M6 S docs] (VISION.md)
- 0912 Watcher notes: type your own note on a year or place. [L S] (own)
- 0913 Observer prediction game: guess which civ leads in 200 years, scored later. [L S] **CONFLICT:** edges toward playing; keep it outside the sim. (own)
- 0914 Undo for UI actions only (closing panels, camera moves). [M6 S] (WB 574)
- 0915 Camera smoothing that respects integer zoom. [M6 S docs] (CLAUDE.md)
- 0916 Edge-of-screen indicators pointing to off-screen events. [L S] (own)
- 0917 Region detail layer at 8x zoom showing houses and fields. [L L docs] (VISION.md zoom levels)
- 0918 Statistics export to CSV. [L S cheap] (own)
- 0919 Watch from a civ's eyes: map and chronicle as that civ knows them. [L M docs] (VISION.md one-sided histories)
- 0920 Ages progress bar per continent. [L S] (own)
- 0921 Leaderboard of current top civs by land, population, tech. [M6 S cheap] (own)
- 0922 Graph of civ count over time. [M6 S cheap] (own)
- 0923 Graph of the largest civ's share of land over time. [M6 S cheap docs] (CIV_IDEAS anti-snowball check)
- 0924 Auto camera tour of the world at the start of each century. [L S] (own)
- 0925 Remember camera and panel layout between sessions. [M6 S cheap] (own)
- 0926 Watch party layout: big map, chronicle in large text, for a second monitor or stream. [L S] (own)
- 0927 Camera "orbit" of a city: slow pan around it at close zoom. [L S cheap] (own)
- 0928 Region time-lapse: pick one region and see its owners as a strip of colors over time. [L S] (own)

#### 21. UI and information design

> Sources: Figma mockup (dark see-through panels, brass accent, Instrument Sans and EB Garamond), CIV_IDEAS ("why" panels, cluttered UI is a top complaint for Civ VII, Old World, Songs of Syx and EU5), the Dec 19 improvements review (missing start, save and end screens; contrast and colorblind checks; age labels too close).

- 0929 Title screen with seed input and world settings. [M6 S docs] (improvements review)
- 0930 Loading screen showing map generation stages. [M1 S cheap] (own)
- 0931 End screen with hall of fame and export buttons. [M6 S docs] (improvements review)
- 0932 Save and load screen. [L S docs] (improvements review)
- 0933 Settings screen: speed defaults, alerts, audio, accessibility. [M6 S] (own)
- 0934 Top bar: year, age, speed, pause, alerts. [M6 S docs] (Figma)
- 0935 Civ panel with tabs: overview, history, rulers, relations, stats. [M6 M docs] (Figma)
- 0936 History log panel docked on the right. [M5 S docs] (Figma)
- 0937 Region panel. [M6 S] (own)
- 0938 "Why" panel showing the causes behind the current state of a civ. [M6 S docs] (CIV_IDEAS)
- 0939 Tooltips everywhere with plain explanations. [M6 S] (own)
- 0940 Nested tooltips like CK3 for terms. [L M] (CK3)
- 0941 Glossary of terms used in the UI. [L S cheap] (own)
- 0942 Panels collapsible so the map stays the star. [M6 S cheap] (own)
- 0943 UI scale setting. [M6 S cheap] (own)
- 0944 Keyboard shortcuts overlay. [M6 S cheap] (own)
- 0945 Civ color swatch next to every civ name. [M6 S cheap] (own)
- 0946 Status icons for at war, in plague, in famine, golden age. [M6 S cheap] (own)
- 0947 Numbers formatted consistently (thousands separators, years). [M6 S cheap] (own)
- 0948 Panel transitions under 150 ms. [M6 S cheap] (own)
- 0949 Breadcrumbs when jumping between linked pages. [L S] (own)
- 0950 Back and forward buttons in the encyclopedia. [L S cheap] (own)
- 0951 Empty states: what a panel shows before anything has happened. [M6 S cheap] (own)
- 0952 Onboarding hint cards for first-time watchers. [M6 S] (own)
- 0953 Age labels spaced so they never overlap. [M6 S cheap docs] (Figma known fixes)
- 0954 Place names on the map in EB Garamond, scaled by importance. [M6 S docs] (Figma)
- 0955 Labels that avoid covering each other. [M6 M docs] (Figma known fixes)
- 0956 Labels fade in by zoom level. [M6 S] (own)
- 0957 Civ names curved along their territory at far zoom. [L M] (own)
- 0958 Alert banner style for major events. [M6 S cheap] (own)
- 0959 Toasts for minor events that stack and auto-hide. [M6 S cheap] (own)
- 0960 Sortable civ list. [M6 S cheap] (own)
- 0961 Filter for showing only living civs. [M6 S cheap] (own)
- 0962 Small charts drawn in the brass and palette colors only. [M6 S cheap docs] (art rules)
- 0963 Responsive layout for small laptop screens. [M6 S] (own)
- 0964 Theme variables in CSS so contrast fixes happen in one place. [M6 S cheap docs] (Figma style sheet)
- 0965 Panel pinning: keep a civ panel open while following another. [L S] (own)
- 0966 Comparison tables between civs. [L S] (own)
- 0967 Run info: seed, settings, version, elapsed time. [M6 S cheap] (own)
- 0968 Copy seed button. [M6 S cheap] (own)
- 0969 Version stamp on screenshots. [M6 S cheap] (own)
- 0970 Confirm dialog only for destructive actions like deleting a save. [L S cheap] (own)
- 0971 Readable chronicle line length (about 70 characters). [M5 S cheap] (own)
- 0972 Panel opacity setting. [M6 S cheap docs] (Figma)

#### 22. Visuals and pixel art

> Sources: CLAUDE.md and VISION.md art rules (biome pixels, integer zoom, 16x16 settlements, 8x8 markers, 12 civ colors, no AI images), WorldBox IdeaBox (buildings by biome 1.1K, castles 1.1K, walls 4.2K, sea update 3K), Songs of Syx (trade carts and storm clouds move on the world map), mapgen4 (hand-drawn atlas look), Worlds: History Simulator (cosmetic day and night).

- 0973 Palette locked in art-direction.md with a test that fails on unknown colors. [M1 S cheap docs] (CLAUDE.md)
- 0974 Sprite linter that checks every sprite grid uses palette indexes only. [M5 S cheap docs] (CLAUDE.md)
- 0975 Animated water with a 2 or 3 frame shimmer. [L S cheap] (WB sea update 3K)
- 0976 Coast foam pixels. [L S cheap] (own)
- 0977 River flow animation. [L S] (own)
- 0978 Forests with tree pixel noise, not flat green. [M1 S] (own)
- 0979 Mountains with a shaded side based on a fixed light direction. [M1 S] (mapgen4)
- 0980 Hill shading at 1x. [M1 S] (mapgen4)
- 0981 Snow caps on high peaks. [M1 S cheap] (own)
- 0982 Fields as checker patterns around cities. [M4 S] (own)
- 0983 Smoke from chimneys at close zoom. [L S cheap] (own)
- 0984 Border line style: solid for firm, dashed for disputed. [M6 S] (own)
- 0985 Border glow pulse on new borders for a few seconds. [M6 S cheap] (own)
- 0986 Civ tint at 30% opacity. [M6 S cheap docs] (Figma)
- 0987 Occupation hatching in the occupier's color. [M6 S] (own)
- 0988 Wonder sprites at 32x32 as an exception to the 16x16 rule. [L S] **CONFLICT:** CLAUDE.md fixes sprites at 16x16 and 8x8; needs an art-direction change. (own)
- 0989 Ship sprites per age. [A4 S] (own)
- 0990 Age-of-sail map grid lines and compass rose overlay. [A4 S cheap] (own)
- 0991 Parchment frame theme for screenshots. [L S] (own)
- 0992 Banner sprites on armies in civ colors. [M6 S cheap] (own)
- 0993 Plague skull marker. [M5 S cheap] (own)
- 0994 Famine wilted-wheat marker. [M5 S cheap] (own)
- 0995 Crown marker on capitals. [M5 S cheap] (own)
- 0996 Temple and church sprite families per faith. [L S] (own)
- 0997 Sprite size grows with settlement tier. [M5 S docs] (CLAUDE.md)
- 0998 Pixel-perfect camera snapping at every zoom. [M6 S docs] (CLAUDE.md)
- 0999 Seasonal palette swaps through palette index remapping, not new colors. [L S] (own)
- 1000 Colorblind-safe civ color set as an alternative. [M6 S docs] (improvements review)
- 1001 Civ colors assigned to keep neighbors distinct. [M3 S] (own)
- 1002 Graph coloring check: no two touching civs share a color. [M3 S cheap] (own)
- 1003 Ancient map style mode: sepia palette for the whole map. [L S] **CONFLICT:** needs a second palette in art-direction.md. (own)
- 1004 Pixel font for small map labels, matching the art. [L S] (own)
- 1005 Road pixels in a dirt color, paved roads in grey. [L S cheap] (own)
- 1006 Volcano with smoke animation. [L S cheap] (own)
- 1007 Earthquake screen shake (tiny, can be turned off). [L S cheap] (own)
- 1008 Flood water spreading over river pixels. [L S] (own)
- 1009 Desert dunes pattern. [M1 S cheap] (own)
- 1010 Sprite gallery page for review. [M5 S cheap] (own)
- 1011 Border lines thicken for older borders, so stable frontiers read as heavier. [L S] (own)
- 1012 Civ tint fades at the edges of control, showing weak frontier hold. [L S] (genre: EU5 control)
- 1013 Map texture shifts with age: rough tracks in the tribal age, neat fields later. [L S] (own)

#### 23. Audio and music

> Sources: VISION.md (music by age: drums early, orchestras later, synths in space), Worlds: History Simulator (planned procedural music per culture, basic UI sounds). Rows marked own are mine. Any audio must follow the CC0-only asset rule.

- 1014 Music by age: drums and flutes, then strings, then orchestra, then synths. [L M docs] (VISION.md)
- 1015 Procedural music per culture from a scale and rhythm generated with the phonology. [L L] (WHS)
- 1016 Ambient sound by zoom and biome: wind, sea, birds. [L M] (own)
- 1017 Battle sounds when the camera is near a battle. [L S] (own)
- 1018 Bells for a new ruler, horns for war. [L S cheap] (own)
- 1019 Quiet UI clicks. [M6 S cheap] (WHS)
- 1020 Alert chime for major events, with a volume setting. [M6 S cheap] (own)
- 1021 Mute while backgrounded. [M6 S cheap] (own)
- 1022 Music intensity follows world tension (number of wars). [L M] (own)
- 1023 Silence after a great collapse for a few seconds. [L S cheap] (own)
- 1024 Age transition fanfare. [L S cheap] (own)
- 1025 Separate volume sliders: music, ambient, alerts. [M6 S cheap] (own)
- 1026 Only CC0 audio, logged in THIRD_PARTY.md. [L S cheap docs] (CLAUDE.md licensing)
- 1027 Audio off by default on first launch. [M6 S cheap] (own)
- 1028 City hum at close zoom that grows with size. [L S] (own)
- 1029 Plague bells in afflicted cities. [L S cheap] (own)
- 1030 Rain and storm sounds tied to weather sprites. [L S] (own)
- 1031 Ship creaks and gulls at ports. [A4 S cheap] (own)
- 1032 Industrial clank and whistles. [A5 S cheap] (own)
- 1033 Radio static in the modern age. [A6 S cheap] (own)
- 1034 Space hum in the space age. [A8 S cheap] (own)
- 1035 Leitmotif per civ that plays when the camera follows it. [L M] (own)
- 1036 Music that never repeats the same track twice in a row. [L S cheap] (own)
- 1037 Audio tied to the deterministic event stream so replays sound the same. [L S] (own)
- 1038 Audio sprites loaded lazily to keep the build small. [L S cheap docs] (CLAUDE.md)
- 1039 Choir swell when a new faith is born. [L S cheap] (own)
- 1040 Muffled audio when paused. [M6 S cheap] (own)

#### 24. Later ages: sail to space

> Sources: VISION.md arc of ages and Later list, WorldBox IdeaBox ("Modern update" 709 votes, marked not planned, so the gap is real), CIV_IDEAS (industrialization easier for small states), Turchin and Maddison for calibration. Everything here waits until M6 is done.

- 1041 Exploration ships that reveal new continents to civs that had no contact. [A4 M docs] (VISION.md)
- 1042 Colonies with a home country link that weakens with distance. [A4 M docs] (VISION.md)
- 1043 Trading companies that act like small states. [A4 M] (own)
- 1044 Global trade network that moves crops and diseases across oceans. [A4 M] (own)
- 1045 Navigation techs gate which oceans can be crossed. [A4 S] (own)
- 1046 Coal and iron decide who industrializes. [A5 M docs] (VISION.md)
- 1047 Labor movements and strikes. [A5 S] (own)
- 1048 Nationalism splitting old empires. [A5 M] (own)
- 1049 Mass migration to industrial cities. [A5 S] (own)
- 1050 Industrialization easier for smaller, newer states. [A5 S docs] (CIV_IDEAS)
- 1051 World wars with alliance blocs. [A6 L docs] (VISION.md)
- 1052 Nuclear weapons, rarely used, leaving scars. [A6 M docs] (VISION.md)
- 1053 City lights at night. [A6 S docs] (VISION.md)
- 1054 Decolonization wave. [A6 M] (own)
- 1055 Global institutions. [A6 M] (own)
- 1056 Electricity spreading as lights from cities outward. [A6 S] (own)
- 1057 Airplanes and airports. [A6 S] (own)
- 1058 Ideological blocs. [A6 M] (own)
- 1059 Information age: ideas spread almost instantly. [A7 M docs] (VISION.md)
- 1060 Revolutions spreading across borders in waves. [A7 M docs] (VISION.md)
- 1061 Internet as a contact network that ignores distance. [A7 M] (own)
- 1062 Satellites as tiny orbiting sprites at the map edge. [A8 S docs] (VISION.md)
- 1063 Moon base and Mars colony shown in an inset. [A8 M docs] (VISION.md)
- 1064 Colony ships as the long-term ending. [A8 L docs] (VISION.md)
- 1065 Space race between two rivals. [A8 M] (own)
- 1066 New world seed from where the last ship lands. [A8 XL docs] **CONFLICT:** VISION.md cut the colony ship ending for now. (VISION.md)
- 1067 Terraforming. [A8 L docs] **CONFLICT:** VISION.md cut terraforming until the space age exists. (VISION.md)
- 1068 Space age stats: launches, colonies, population off-world. [A8 S cheap] (own)
- 1069 Each later age adds one visible map change. [A4 S docs] (VISION.md)
- 1070 Age-specific chronicle styles: newspaper headlines in the industrial age. [A5 S] (own)
- 1071 Telegraph lines on the map. [A5 S] (own)
- 1072 Oil fields and pipelines. [A6 S docs] (VISION.md resources)
- 1073 Modern borders that freeze more, with fewer conquests. [A6 S] (own)
- 1074 Population boom then plateau. [A6 S] (own)
- 1075 Pollution map mode. [A5 S cheap docs] (VISION.md)
- 1076 Collapse of modern states into failed states. [A6 S] (own)
- 1077 Rogue states and terrorism kept abstract. [A7 S] (own)
- 1078 Late-run end condition options: none, colony ship, collapse. [A8 S] (own)
- 1079 Alternative endings: humanity stays planet-bound, or collapses back to the medieval age. [A8 S] (own)
- 1080 Post-collapse restart: the sim goes on after a world collapse. [A8 M] (own)
- 1081 Space colonies that rebel. [A8 M docs] **CONFLICT:** VISION.md cut colony rebellions until the space age exists. (VISION.md)
- 1082 Calibrate industrial growth against Maddison. [A5 S] (Maddison)
- 1083 Modern-age performance check: tick time stays flat with many more objects. [A6 S docs] (CIV_IDEAS)
- 1084 Superpower influence spheres. [A6 M docs] **CONFLICT:** VISION.md cut superpowers until modern politics work. (VISION.md)
- 1085 Globe view for the modern and space ages. [A6 L docs] **CONFLICT:** VISION.md cut globe view; flat map is far simpler. (VISION.md)

#### 25. World setup, settings and scenarios

> Sources: Dwarf Fortress world gen parameters, Songs of Syx (world settings before start), Worlds: History Simulator (map editor for sea level, temperature, rainfall; brush for cells), Ages of Conflict (scenario and map editor praised 46 times on Steam, via CIV_IDEAS), CIV_IDEAS (world sliders), WorldBox IdeaBox (prehistory 467).

- 1086 Sea level, temperature, rainfall sliders. [M1 S] (WHS)
- 1087 Number of starting tribes. [M2 S cheap] (CIVS)
- 1088 Starting point: one origin or many. [M2 S] (WHS)
- 1089 Start year label (for example 10,000 BCE). [M2 S cheap] (own)
- 1090 Disaster frequency slider. [L S cheap] (own)
- 1091 Plague severity slider. [L S cheap] (own)
- 1092 War frequency slider through a base aggression value. [L S] (own)
- 1093 Tech speed slider. [L S cheap] (own)
- 1094 Realism preset vs dramatic preset. [L S] (own)
- 1095 Presets saved by name. [L S cheap] (own)
- 1096 Settings are part of the world code. [M1 S docs] (VISION.md)
- 1097 Map editor before the run: raise land, paint biomes. [L L] (WHS, Ages of Conflict)
- 1098 Cell brush for single regions. [L M] (WHS)
- 1099 Scenario files: hand-placed civs and borders. [L L] (Ages of Conflict)
- 1100 Earth-like map template. [L M] (YEM)
- 1101 Fictional world imports (custom heightmap PNG). [L M] (YEM)
- 1102 Prehistory start with megafauna. [L S] (WB 467)
- 1103 Start at a later age with pre-built kingdoms. [L M] (own)
- 1104 Random settings button. [M1 S cheap] (own)
- 1105 Settings summary card shown on the title screen. [M6 S cheap] (own)
- 1106 Settings validation that warns about broken combos (no land). [M1 S cheap] (own)
- 1107 World code includes a version number so old codes do not silently change. [M1 S docs] (VISION.md rule 4)
- 1108 Seed of the day. [L S cheap] (own)
- 1109 Seed gallery of interesting worlds found during tuning. [L S] (own)
- 1110 Culture count slider. [M3 S cheap] (own)
- 1111 Faith on or off for testing. [L S cheap] (own)
- 1112 Debug presets for agents: tiny world, 50 years. [M0 S cheap] (own)
- 1113 Mirror world: same terrain, different history seed, to compare how history varies. [L S] (own)
- 1114 History seed separate from map seed in the world code. [M1 S] **CONFIRMED CORE.** (own)

#### 26. Modding and data-driven content

> Sources: Unciv (rules as data, modder guide), Worlds: History Simulator (mod support for biomes, layers, discoveries), CIV_IDEAS (content as data from M4, Civ IV still loved for mods), Nick Peters-Luciani (processes added or removed with little coupling; settings exposed automatically).

- 1115 Tech, age, building and event tables as JSON or RON files. [M4 S] (UN)
- 1116 Name bases as data files. [M3 S cheap] (AZ)
- 1117 Biome table as data. [M1 S cheap] (WHS)
- 1118 Sprite grids as data, not code, so modders can add them. [L S] (own)
- 1119 Palette file editable by mods, with a validator. [L S] (own)
- 1120 Event templates as data. [M5 S] (UN)
- 1121 Mod folder loaded at startup. [L M docs] (CIV_IDEAS)
- 1122 Mod load order and conflicts report. [L S] (own)
- 1123 Schema files for every data table with validation tests. [M4 S cheap] (own)
- 1124 Hot reload of data files in dev mode. [L S] (own)
- 1125 Mod checksum in the world code so shared seeds say which mods were on. [L S] (own)
- 1126 Ruleset presets (realistic, fantasy-lite). [L M] (FC rulesets)
- 1127 Custom culture packs. [L S] (own)
- 1128 Custom flag motif packs. [L S cheap] (own)
- 1129 Settings auto-exposed from data so new rules get UI without code. [L M] (Nick Peters-Luciani)
- 1130 Modding guide in docs. [L S] (UN)
- 1131 Example mod in the repo. [L S cheap] (own)
- 1132 Data diff tool showing what a mod changes. [L S] (own)
- 1133 Fantasy species as a mod only. [L M docs] **CONFLICT:** VISION.md cut fantasy mode; fits Age of Myth better. (VISION.md)
- 1134 Scripting hooks. [L L] **CONFLICT:** scripts must not break determinism; only pure functions over core state. (own)
- 1135 Event condition language small enough to test. [L M] (own)
- 1136 Mod sandbox: data only, no code. [L S] (own)
- 1137 Steam Workshop or itch mod hosting. [L M] **CONFLICT:** needs a server or store account, which breaks the no-server rule. (own)
- 1138 Data tables documented with examples. [M4 S cheap] (own)
- 1139 Localization files for UI strings. [L M] (own)
- 1140 Translation of the chronicle templates. [L L] (own)
- 1141 Mod compatibility version field. [L S cheap] (own)
- 1142 Content linter for missing references. [M4 S cheap] (own)
- 1143 Map pack format for shared scenarios. [L M] (own)
- 1144 Mod showcase page in the title screen. [L S] (own)
- 1145 Era packs: a mod adds one age as a data bundle. [L M] (genre: Unciv mods)
- 1146 Name base packs from public-domain word lists only. [L S cheap] (own)

#### 27. Saves, replay and sharing

> Sources: CIV_IDEAS (record history from tick one; the CK3 history extractor could not rebuild timelapses because saves never recorded history), Dwarf Fortress legends export (up to 1 GB on big worlds), Historia (exports history to JSON for an explorer app), Worlds: History Simulator (time travel without loading a save).

- 1147 Record region owner per tick from tick one. [M3 S docs] (CIV_IDEAS)
- 1148 Delta compression of the owner history. [M3 S docs] (CIV_IDEAS)
- 1149 Event list saved with the history. [M3 S docs] (CIV_IDEAS)
- 1150 Save file: world code plus recorded history plus current state. [L M] (own)
- 1151 Saves versioned with a migration path. [L S] (own)
- 1152 Replay from history alone without re-simulating. [L M] (own)
- 1153 Re-simulate from the seed to check a save (determinism check). [L S cheap docs] (CLAUDE.md)
- 1154 Export history to JSON for outside tools. [L S] (Historia)
- 1155 JSON schema for the export. [L S cheap] (own)
- 1156 Share a world as a short code. [M1 S docs] (VISION.md)
- 1157 Share a replay file. [L S] (own)
- 1158 Map snapshot export each century. [M5 S docs] (CIV_IDEAS)
- 1159 Autosave every 50 years. [L S cheap] (own)
- 1160 Save size budget test (under 20 MB at year 1,000). [L S cheap] (DF warning)
- 1161 Legends export compatible with a simple web viewer. [L M] (DF Legends Viewer)
- 1162 Save thumbnails. [L S cheap] (own)
- 1163 Load any save into a read-only replay mode. [L S] (own)
- 1164 Crash recovery from the last autosave. [L S] (own)
- 1165 Seed reproduction report attached to bug reports. [M6 S cheap] (own)
- 1166 Golden files for several seeds, not just 42. [M5 S cheap] (own)
- 1167 Save browser with sort by date and world name. [L S cheap] (own)
- 1168 IndexedDB storage in the browser. [L S] (own)
- 1169 Save to file on disk through the browser download API. [L S cheap] (own)
- 1170 Import a save by drag and drop. [L S cheap] (own)
- 1171 History compaction for very long runs. [L M] (own)
- 1172 Record camera path for replays. [L S] (own)
- 1173 Replays playable at any speed. [L S] (own)
- 1174 Diff two runs of the same seed to find nondeterminism. [M5 S] (own)
- 1175 Story card export: one image with map, title and three key events of a run. [L S] (own)
- 1176 Seed comparison page: two runs of the same map with different history seeds. [L M] (own)

#### 28. Performance and engineering

> Sources: CIV_IDEAS (late-game slowdown is a top complaint across CK3, EU5, Victoria 3, Stellaris, Old World), CK3 dev diary 36 (threading, AI tasks at a lower cadence, trimming costs players will not notice), VISION.md Rust and Wasm notes (ChaCha streams, no usize sampling, NaN out of state), CLAUDE.md hard rules.

- 1177 Late-run speed check: tick time at year 1,000 within 1.5x of year 100. [M6 S cheap docs] (CIV_IDEAS)
- 1178 Per-system tick timing printed in a debug overlay. [M3 S cheap] (own)
- 1179 Structure-of-arrays region data for cache-friendly loops. [M1 M] (own)
- 1180 Typed array views into Wasm memory, no per-frame copies. [M0 S docs] (CLAUDE.md)
- 1181 Dirty flags so the renderer only redraws changed regions. [M6 S] (own)
- 1182 Border mesh rebuilt only when ownership changes. [M6 S] (own)
- 1183 Sprite atlas in one texture. [M5 S cheap] (own)
- 1184 Spatial index for nearest-city queries. [M3 S docs] (rstar in VISION.md)
- 1185 Event list capped per tick with an overflow counter. [M5 S cheap] (own)
- 1186 Integer or fixed-point math in hot paths to avoid float drift. [M1 M docs] (VISION.md determinism notes)
- 1187 NaN guard asserts in debug builds. [M0 S cheap docs] (VISION.md)
- 1188 Separate RNG stream per subsystem. [M0 S docs] (VISION.md)
- 1189 Benchmarks for the tick loop in cargo bench. [M2 S cheap] (own)
- 1190 Memory budget check: core under a set number of MB at year 1,000. [M6 S cheap] (own)
- 1191 Wasm binary size budget. [M0 S cheap] (own)
- 1192 wasm-opt in the release build. [M0 S cheap] (own)
- 1193 Worker message protocol kept tiny. [M0 S docs] (CLAUDE.md)
- 1194 Profile at peak civ count, not only at start. [M6 S docs] (CIV_IDEAS)
- 1195 Lower AI cadence for civs far from any contact, decided by game state, never the camera. [M4 S] (CK3)
- 1196 Camera-based level of detail in the simulation. [M6 M docs] **CONFLICT:** breaks same-seed history; only rendering may depend on the camera. (improvements review)
- 1197 Render-only level of detail: fewer sprites when zoomed out. [M6 S] (own)
- 1198 Frame budget: rendering never blocks on the core. [M0 S docs] (VISION.md)
- 1199 Double-buffered state snapshots for the renderer. [M3 M] (own)
- 1200 Region count stress test at 500 and 2,000. [M6 S cheap docs] (VISION.md targets)
- 1201 History buffer stored outside the hot state. [M3 S] (own)
- 1202 Chronicle text built lazily, only when shown. [M5 S] (own)
- 1203 String interning for names. [M3 S cheap] (own)
- 1204 No allocation in the tick loop after warm-up. [M6 M] (own)
- 1205 Determinism test across Linux and Windows browsers. [M5 S docs] (VISION.md)
- 1206 Golden run in CI. [M5 S cheap docs] (CLAUDE.md)
- 1207 Clippy and rustfmt gates. [M0 S cheap] (own)
- 1208 Feature flags for systems so they can be turned off in tests. [M3 S] (own)
- 1209 Snapshot hashing per tick for fast nondeterminism hunting. [M3 S cheap] (own)
- 1210 Mold linker and a small crate for fast builds. [M0 S cheap docs] (CLAUDE.md)
- 1211 Incremental builds kept under a minute on the hard disk. [M0 S docs] (VISION.md risks)
- 1212 Multi-threading kept off until the single thread is maxed. [L S docs] (VISION.md)
- 1213 Order-independent parallel steps if threads are ever added. [L M docs] (VISION.md)
- 1214 GPU shader for the biome map at high zoom. [L M docs] (fastnoise-lite note in VISION.md)
- 1215 Off-screen canvas rendering in a worker. [L M] (own)
- 1216 Low-spec mode for weaker laptops. [L S] (own)
- 1217 Per-subsystem time budget in the debug overlay with a warning color. [M3 S cheap] (own)
- 1218 Region graph precomputed once at world creation and never rebuilt. [M1 S] (own)

#### 29. Testing, tuning and agent workflow

> Sources: VISION.md milestone checks and risks ("not fun to watch" is the real test at M4), CIV_IDEAS failure checks (frozen world, endless war, one civ eats the map, stagnation), CLAUDE.md job rules, your plan to have Opus orchestrate Sonnet and DeepSeek Flash jobs (memory). Rows marked cheap are scoped for one session on a cheaper coding model.

- 1219 Frozen-world check: civ count and borders change every century on 10 seeds. [M4 S cheap docs] (CIV_IDEAS)
- 1220 Endless-war check: average war and peace lengths inside a band. [M4 S cheap docs] (CIV_IDEAS)
- 1221 Snowball check: largest civ's land share stays under a cap on most seeds. [M4 S cheap docs] (CIV_IDEAS)
- 1222 Stagnation check: at least one big event per continent per century. [M4 S cheap docs] (CIV_IDEAS)
- 1223 Cause check: every logged event has a cause. [M5 S cheap docs] (CIV_IDEAS)
- 1224 Identity check: no civ changes name and culture in one step without a reason. [M5 S cheap docs] (CIV_IDEAS)
- 1225 Tuning dashboard: run 50 seeds headless and chart the key numbers. [M4 M] **CONFIRMED CORE.** (own)
- 1226 Headless CLI runner for the core. [M2 S cheap] **CONFIRMED CORE.** (own)
- 1227 Batch seed runner that writes CSV summaries. [M4 S cheap] (own)
- 1228 Parameter sweep tool for one constant at a time. [M4 S] (own)
- 1229 "Fun proxy" metrics: events per century, border changes, named wars. [M4 S] (own)
- 1230 Calibration against Cliopatria empire lifespans. [L M] (Cliopatria)
- 1231 Calibration against HYDE population curves. [L S] (HYDE)
- 1232 Each job brief lists files, contract and proving test. [M0 S cheap docs] (CLAUDE.md)
- 1233 Job template file for agents. [M0 S cheap docs] (CLAUDE.md)
- 1234 Job size rule: one system, one file group, one test. [M0 S cheap] (own)
- 1235 Contract change requests as a small Markdown form. [M0 S cheap docs] (CLAUDE.md)
- 1236 Screenshot diff tests for the map at fixed seeds. [M1 S cheap docs] (VISION.md)
- 1237 Property tests for map generation (all land reachable, rivers flow downhill). [M1 S cheap] (own)
- 1238 Fuzz world settings for crashes. [M1 S cheap] (own)
- 1239 Long soak test: 5,000 years headless without panics. [M6 S cheap] (own)
- 1240 Regression seeds added whenever a bug is found. [M2 S cheap] (own)
- 1241 Assertion that ids are never reused. [M3 S cheap docs] (CLAUDE.md)
- 1242 Test that the browser never writes to core state. [M0 S cheap docs] (CLAUDE.md)
- 1243 Event text snapshot tests. [M5 S cheap] (own)
- 1244 Performance regression test in CI. [M6 S cheap] (own)
- 1245 Agent-readable changelog per milestone. [M0 S cheap] (own)
- 1246 Review checklist for the orchestrator. [M0 S cheap] (own)
- 1247 Cost log per job (which model, tokens, result). [M0 S cheap] (own)
- 1248 Flash-model task list kept separate from Sonnet tasks. [M0 S cheap] (own)
- 1249 Playtest notes template for your own watching sessions. [M4 S cheap] (own)
- 1250 "Watch report" generated after a headless run: biggest civ, longest war, collapses. [M4 S] (own)
- 1251 Seed-of-interest finder that flags runs with high story scores. [L S] (own)
- 1252 Design doc per system written before code. [M0 S docs] (CLAUDE.md)
- 1253 Story-quality rubric you fill in after a playtest (1 to 5 per age). [M4 S cheap] (own)
- 1254 Agent prompt library: reusable job briefs for common job types. [M0 S cheap] (own)

#### 30. Accessibility and comfort

> Sources: the Dec 19 improvements review (contrast and colorblind checks), common accessibility practice. Rows marked own are mine.

- 1255 Pattern overlays as an alternative to color for borders. [L S] (own)
- 1256 Text size setting. [M6 S cheap] (own)
- 1257 High-contrast panel theme. [M6 S cheap] (own)
- 1258 Reduced motion setting: no screen shake, no glides. [M6 S cheap] (own)
- 1259 Screen reader labels on UI controls. [L S] (own)
- 1260 Keyboard-only navigation of all panels. [L S] (own)
- 1261 Pause on focus loss option. [M6 S cheap] (own)
- 1262 Flashing effects kept below seizure thresholds. [M6 S cheap] (own)
- 1263 Readable font weights over the map. [M6 S cheap docs] (Figma)
- 1264 Chronicle text-to-speech through the browser speech API, optional. [L S] (own)
- 1265 Dyslexia-friendly font option for the chronicle. [L S cheap] (own)
- 1266 Contrast test on panel colors in CI. [M6 S cheap docs] (improvements review)
- 1267 Mouse-free camera with arrow keys. [M6 S cheap] (own)
- 1268 Big cursor option. [L S cheap] (own)

#### 31. Realism, calibration and history models

> Sources: Turchin et al. 2013 and the GUARD replication, structural-demographic theory and Secular Cycles, Seshat and Cliopatria, HYDE 3.2, Maddison, D-PLACE, Jared Diamond's ideas (all in VISION.md), plus Axelrod 1997 and Jansson 2026 for spread models. Use the data to tune, never ship NC data.

- 1269 Turchin conquest and diffusion loop as the base of state formation. [M4 M] (TUR)
- 1270 Ultrasociality trait per region. [M4 S] (TUR)
- 1271 Secular cycles: century-long growth, stagnation, crisis, depression phases per civ. [M4 M] (Secular Cycles)
- 1272 Phase shown in the civ panel ("in crisis phase"). [M6 S cheap] (own)
- 1273 Elite numbers, wages, treasury and legitimacy as the four SDT gauges. [M4 S] (TUR)
- 1274 Empire size limits emerge from admin tech and terrain, not caps. [M4 S docs] (CIV_IDEAS)
- 1275 Axis orientation effect: east-west continents spread crops faster. [M4 S docs] (Diamond via VISION.md)
- 1276 Steppe proximity drives early empire formation. [M4 S] (TUR)
- 1277 Real distributions of empire lifespans as a tuning target. [L S] (Cliopatria)
- 1278 Real spacing of first cities after farming as a target. [L S] (HYDE)
- 1279 Environment shapes culture traits (herding in dry grassland). [L S] (D-PLACE)
- 1280 Big-man and chiefdom stages before states. [M3 S] (own)
- 1281 Writing appears only after cities and a surplus. [L S] (Seshat)
- 1282 Institutions appear in realistic orders. [L S] (Seshat)
- 1283 State capacity grows slowly and can fall fast. [L S] (own)
- 1284 Warfare intensity rises with population density. [L S] (own)
- 1285 Collapse is more likely after long peace and elite growth. [L S] (TUR)
- 1286 Disease load explains some contact shock outcomes. [L S docs] (VISION.md)
- 1287 Agricultural surplus decides how many specialists exist. [M4 S] (own)
- 1288 Model notes in docs: each mechanic links the source it came from. [M4 S cheap] (own)
- 1289 Sanity tests: no city above a size the tech allows. [M4 S cheap] (own)
- 1290 Pre-modern population density caps per biome. [M2 S] (HYDE)
- 1291 Random attacks beat "attack the weakest" for realism. [M3 S] (GUARD)
- 1292 Small states should not be too common (a known Turchin model weakness). [M4 S] (GUARD)
- 1293 Shape of empires checked: not just blobs, follows rivers and plains. [L S] (GUARD)
- 1294 Calibration report generated each milestone. [M4 S] (own)
- 1295 Realism slider that loosens calibration for drama. [L S] (own)
- 1296 Diamond's ideas flagged as tuning ideas, not settled science, in the docs. [M4 S cheap docs] (VISION.md)
- 1297 Historical analog notes: the chronicle can say "a Rome-like collapse" in debug mode only. [L S] (own)
- 1298 Alternate history presets inspired by real patterns (river valley start, steppe start). [L S] (own)
- 1299 Steppe-sown frontier length as a measured number per seed. [M4 S cheap] (TUR)
- 1300 Empire shape metric: compactness score tracked per century. [L S cheap] (GUARD)

#### 32. Story layer additions (first build group)

> Sources: your 19 Dec guiding goal ("see a world unfold like im reading a fantasy manga"), the coordinator's story-layer list you agreed to, CK3 (characters as the story engine), Caves of Qud (events reuse earlier facts). Rows marked own are mine. These fill gaps that existing rows didn't cover; the full story group is listed in Part 2.

- 1301 Follow one named character (ruler, hero, rival) from birth to death; when they die the camera offers their heir or killer. [M6 S] **STORY FIRST.** (own)
- 1302 Cast list at the start of each chapter: the key characters in it, with portrait, name and role. [M5 S] **STORY FIRST.** (own)
- 1303 Story arcs as named chapters ("The Fall of Vaelor") with a title, a start date, an end date and a short recap. [M5 M] **STORY FIRST.** (own)
- 1304 "Previously" recap card when a new chapter starts or you come back after a long skip. [M6 S] **STORY FIRST.** (own)
- 1305 Tension score per civ and per pair of rivals (border dispute, weak heir, empty treasury, grudges), tracked before anything breaks. [M4 S] **STORY FIRST.** (own)
- 1306 Foreshadowing lines in the chronicle when tension passes a threshold ("Whispers grew of the heir's weakness"). [M5 S] **STORY FIRST.** (QUD, own)
- 1307 Storm-cloud icons over regions and courts where tension is high, so trouble is visible before it breaks. [M6 S cheap] **STORY FIRST.** (own)
- 1308 Story-aware speed: auto-slow uses the importance score and open arcs so the camera stays on climaxes; this changes playback speed only, never tick length. [M6 S] **STORY FIRST.** (own)
- 1309 Coronations, foundings and declarations of war flagged as watch moments that always slow playback. [M5 S cheap] **STORY FIRST.** (own)
- 1310 Protagonist picks: at each century the sim suggests three characters worth following. [L S] **STORY FIRST.** (own)
- 1311 Relationship strip for a followed character: allies, rivals, family, with how each tie changed. [L S] **STORY FIRST.** (CK3, own)
- 1312 Chapter cover card: a manga-style title card with a map snapshot at each chapter start. [M6 S] **STORY FIRST.** (own)

### Summary

#### Counts

- **Ideas in this list:** 1,312 in 32 systems.
- **New:** 1,067. **Spelling out something already in your docs:** 245 (tagged docs).
- **Flagged for a cheap coding model:** 306.
- **Conflicts with VISION.md or CLAUDE.md:** 18.
- **By effort:** S 1081, M 214, L 15, XL 2.

| Milestone | Ideas |
|---|---|
| M0 | 24 |
| M1 | 48 |
| M2 | 28 |
| M3 | 66 |
| M4 | 120 |
| M5 | 78 |
| M6 | 155 |
| L | 678 |
| A4 | 35 |
| A5 | 31 |
| A6 | 31 |
| A7 | 5 |
| A8 | 13 |

The docs tag is applied by rule: a row is tagged docs when every source it names is one of your own files. A few dozen rows sourced elsewhere still overlap Part 7 closely (for example 0794, chained odds, is close to CIV_IDEAS' chained-odds idea). Even if all of those were removed, the new count stays above 1,000.

About two thirds of the rows are tagged own: ideas I wrote while working through each system, shaped by that group's sources but not lifted from one place. About a third trace to a named repo, game, board or paper.

#### Strongest picks

Chosen for fit with your CK3-pacing direction, low cost, and how much they help the M4 "is it fun to watch" test. None of them breaks a rule. Picks 1, 2, 4 and 5 are confirmed core features (19 Dec 2026).

1. **0006 Every construction stores a start and finish date. Confirmed core.** Cheap now (M3), and it is what lets the map show building progress between era-based ticks. Do it before the data layout sets.
2. **0267 Building stage sprites and 0209 scaffolding. Confirmed core.** Foundation, frame, roof, done, plus scaffolding over busy cities. The most direct answer to "see them building". Both cheap.
3. **0001 Speed ladder and 0002 auto-slow on big events.** Watch speed near CK3 pace, skip speed for quiet centuries, and the game slows itself when something matters.
4. **1114 History seed separate from map seed. Confirmed core.** Same world, different history. It makes tuning far easier (compare runs on one map) and gives you "mirror world" comparisons for free (1113).
5. **1226 Headless runner and 1225 tuning dashboard. Confirmed core.** Run 50 seeds without the browser and chart wars, collapses and border changes. This is how you find out at M4 whether the world is fun before you build more.
6. **0212 Buildings appear when a city crosses a size threshold.** From Aperocky/prehistoric. In a zero-player game nobody chooses to build, so growth has to trigger it. Simple rule, visible result.
7. **0720 Border friction score.** Shared border length times cultural difference. Gives every war a readable cause and feeds the cause field.
8. **1271 Secular cycles phase per civ.** Growth, stagnation, crisis, depression, shown in the civ panel. Turns the SDT variables you already plan into something a watcher can read.
9. **0122 and 0124 domesticable crops and animals, horses rare by design.** Makes VISION.md's uneven start concrete and gives steppe nomads a real reason to exist.
10. **0785 Successor states named after the fallen empire and 0897 ghost borders.** "Eastern Vael" and a faint outline of the old empire's peak. Small cost, big sense of history.
11. **0845 Obituaries for civs.** Born, peak, fall, cause, heirs. Extends the kingdom-lifespan request that tops WorldBox's UI board.
12. **0826 Rise of a nobody.** The chronicle notices when a minor tribe becomes the largest civ. Cheap arc detection with a strong story payoff.

#### Conflicts

Each of these needs a rule change in VISION.md or CLAUDE.md before anyone builds it.

- 0138 Animal extinctions logged when hunting pressure wipes out game: VISION.md cut wildlife as a sim; keep as a number per region only
- 0700 Cold wars between two blocs: VISION.md cut superpowers and cold wars until modern politics work
- 0780 Meteor strike as a once-in-a-world event, odds from the seed only: VISION.md cut meteors as nudges; only allowed as rare natural odds, never as a button
- 0811 Pacing director only nudging timing, never spawning: only if M4 is dull; must never spawn events or read the camera
- 0861 Optional LLM rewrite of chronicle text, outside the core: breaks the no-network rule and same-seed text unless it only rephrases saved events, off by default
- 0907 Branch from a past year into an alternate history: VISION.md cut what-if rewind until world codes and saves are solid
- 0913 Observer prediction game: guess which civ leads in 200 years, scored later: edges toward playing; keep it outside the sim
- 0988 Wonder sprites at 32x32 as an exception to the 16x16 rule: CLAUDE.md fixes sprites at 16x16 and 8x8; needs an art-direction change
- 1003 Ancient map style mode: sepia palette for the whole map: needs a second palette in art-direction.md
- 1066 New world seed from where the last ship lands: VISION.md cut the colony ship ending for now
- 1067 Terraforming: VISION.md cut terraforming until the space age exists
- 1081 Space colonies that rebel: VISION.md cut colony rebellions until the space age exists
- 1084 Superpower influence spheres: VISION.md cut superpowers until modern politics work
- 1085 Globe view for the modern and space ages: VISION.md cut globe view; flat map is far simpler
- 1133 Fantasy species as a mod only: VISION.md cut fantasy mode; fits Age of Myth better
- 1134 Scripting hooks: scripts must not break determinism; only pure functions over core state
- 1137 Steam Workshop or itch mod hosting: needs a server or store account, which breaks the no-server rule
- 1196 Camera-based level of detail in the simulation: breaks same-seed history; only rendering may depend on the camera

#### Cheap-model jobs, by system

One-session jobs for DeepSeek Flash or a similar model. Each still needs a job brief with files, contract and test, per CLAUDE.md. Rows tagged Later or A4 to A8 still wait for M6.

- **1. Pacing, time and the calendar:** 0001, 0003, 0004, 0014, 0015, 0018, 0020, 0029, 0030, 0031, 0036, 0038, 0039, 0040, 0041
- **2. Terrain and map generation:** 0053, 0055, 0059, 0061, 0070, 0073, 0077, 0078, 0086
- **3. Climate, weather and seasons:** 0089, 0101, 0116, 0117
- **4. Ecology, wildlife and resources:** 0146, 0155, 0156, 0157, 0160
- **5. Population and demography:** 0164, 0178, 0181, 0182, 0183, 0195, 0199, 0204
- **6. Settlements, buildings and construction you can watch:** 0209, 0231, 0234, 0244, 0251, 0253, 0254, 0258, 0261, 0267, 0270
- **7. Roads, routes and infrastructure:** 0280, 0285, 0293, 0302, 0306
- **8. Economy, production and trade:** 0330, 0344, 0346, 0354, 0362, 0364
- **9. Technology and knowledge:** 0376, 0377, 0378, 0399, 0400, 0408, 0409, 0414
- **10. Culture, language, names and art:** 0428, 0429, 0437, 0448, 0451, 0452, 0455, 0456, 0458, 0469
- **11. Religion, myth and ideas:** 0484, 0485, 0496, 0499
- **12. Politics, government, law and administration:** 0552, 0553, 0560
- **13. Characters, rulers and dynasties:** 0578, 0585, 0596, 0600, 0613, 0615, 0618
- **14. War and the military:** 0623, 0629, 0647, 0652, 0655, 0666, 0674, 0675
- **15. Diplomacy and relations:** 0681, 0694, 0706, 0708, 0718, 0722
- **16. Migration, nomads and frontiers:** 0738, 0751
- **17. Disease, disasters and collapse:** 0771, 0772, 0774, 0783, 0787, 0789
- **18. Events and emergent story arcs:** 0815, 0817, 0821
- **19. Chronicle and storytelling:** 0831, 0843, 0844, 0854, 0855, 0859, 0863, 0864, 0865, 0868, 0872, 0874, 0877
- **20. Observer tools and camera:** 0888, 0889, 0894, 0895, 0896, 0900, 0903, 0904, 0905, 0910, 0918, 0921, 0922, 0923, 0925, 0927
- **21. UI and information design:** 0930, 0941, 0942, 0943, 0944, 0945, 0946, 0947, 0948, 0950, 0951, 0953, 0958, 0959, 0960, 0961, 0962, 0964, 0967, 0968, 0969, 0970, 0971, 0972
- **22. Visuals and pixel art:** 0973, 0974, 0975, 0976, 0981, 0983, 0985, 0986, 0990, 0992, 0993, 0994, 0995, 1002, 1005, 1006, 1007, 1009, 1010
- **23. Audio and music:** 1018, 1019, 1020, 1021, 1023, 1024, 1025, 1026, 1027, 1029, 1031, 1032, 1033, 1034, 1036, 1038, 1039, 1040
- **24. Later ages: sail to space:** 1068, 1075
- **25. World setup, settings and scenarios:** 1087, 1089, 1090, 1091, 1093, 1095, 1104, 1105, 1106, 1108, 1110, 1111, 1112
- **26. Modding and data-driven content:** 1116, 1117, 1123, 1128, 1131, 1138, 1141, 1142, 1146
- **27. Saves, replay and sharing:** 1153, 1155, 1159, 1160, 1162, 1165, 1166, 1167, 1169, 1170
- **28. Performance and engineering:** 1177, 1178, 1183, 1185, 1187, 1189, 1190, 1191, 1192, 1200, 1203, 1206, 1207, 1209, 1210, 1217
- **29. Testing, tuning and agent workflow:** 1219, 1220, 1221, 1222, 1223, 1224, 1226, 1227, 1232, 1233, 1234, 1235, 1236, 1237, 1238, 1239, 1240, 1241, 1242, 1243, 1244, 1245, 1246, 1247, 1248, 1249, 1253, 1254
- **30. Accessibility and comfort:** 1256, 1257, 1258, 1261, 1262, 1263, 1265, 1266, 1267, 1268
- **31. Realism, calibration and history models:** 1272, 1288, 1289, 1296, 1299, 1300
- **32. Story layer additions (first build group):** 1307, 1309

#### What I couldn't verify

- reddit.com is blocked for this browser, so no Reddit wishlists are used, and I did not go round the block through mirrors.
- Pages marked "stored copy" by the fetch tool (Songs of Syx wiki, DF World activities, Worlds itch page, several GitHub READMEs) may lag the live pages.
- Rows tagged genre: name a game whose mechanic I know but did not re-check today.
- I did not read the "World sim: what to improve next" doc itself, only its working notes, so Part 1's improvements-review rows come from those notes.
- CK3 speed figures come from one dev diary's test runs on the developer's hardware; your PC and the Rust core will differ.

---

## Part 9. Design review and open issues

From the Claude Doc "World sim: what to improve next" (review of VISION.md, CIV_IDEAS.md, CLAUDE.md and three Figma screens, 19 Dec 2026), merged here with what has been decided since. At the time of the review, no code existed, no GitHub repo was connected, and the docs/ folder (contracts.md, art-direction.md, build-plan.md) wasn't in the project folder. CIV_IDEAS.md's top 10 picks were treated as adopted.

### The five fixes the review put first

1. **Camera-based detail breaks determinism.** "Less detail far away" makes history depend on where you look, which breaks hard rule 4. Drop it, or base detail on importance (big civs, borders at war), never on the camera. **Status: still open.** Kept as CONFLICT row 1196 and a note on the Part 1 feature.
2. **Ages should belong to civs, not the world.** A global "Ancient" bar contradicts the disparity model. Show each civ's age and turn the bar into "how far the world has spread". **Status: in the feature list** (tech eras per civ, docs rows).
3. **The pacing didn't add up.** Tribal to medieval is roughly 10,000 real years, but runs were planned at 1,000 yearly ticks, and the top speed (about 3 years a second) was slow for skipping. **Status: decided 19 Dec 2026** as era-based ticks (Part 3).
4. **The chronicle will flood.** At fast speed the three-line chronicle scrolls past unread. Events need an importance score as well as the cause field, both in the contract before M5 locks the golden run. **Status: in the feature list** (0013, chronicle throttling).
5. **Write the missing specs before any cheap-model job.** The palette, map resolution and contracts aren't written anywhere visible, so DeepSeek Flash would invent them differently in every session. **Status: still open.**

### Contradictions and gaps found in the vision

| Issue | Why it matters | Fix suggested | Status |
|---|---|---|---|
| "Less detail far away" depends on the camera | Same seed gives a different history depending on where you scrolled | Detail by importance, never by view, or one fixed detail level | Open |
| One age for the whole world in the top bar | Hides the uneven development the game is about | Age per civ, in the civ panel and an Age map mode | In feature list |
| Figma shows 6 ages, VISION.md lists 8 | Age of sail and information age missing from the bar | Show all 8, greyed out until reached | Open; all 8 ages are now in scope |
| Year shown as "1,204 BCE" counting down | A live world can't count down to a year zero it hasn't reached, and BCE ties a fictional world to the real calendar | Count up ("Year 1204"); later each culture names its own era | Open; note that idea 0010 suggests a countdown to a year zero the world picks, which conflicts with this fix. Decide one |
| 1 tick = 1 year, tribal to medieval in about 1,000 ticks | Either runs are 10,000 years long or ages are squeezed | Decide on purpose | Decided: era-based ticks |
| Top speed about 3 years a second | Too slow to skip centuries | A fast-forward that skips drawing at 100+ years a second, plus "skip to next big event" (a Rust tick over 500 regions should take well under a millisecond: an estimate, not measured) | In feature list (0001, 0012) |
| Figma shows features once marked Later (Monarchy, Religion map mode, Allied and Trade relations) | A cheap model building from the mockup builds them | Mark them in Figma or swap in early versions | No longer a scope leak, since everything is in scope; still worth labelling by build order |
| Voronoi regions drawn as pixel art | Straight polygon edges look fake | Warp edges with noise when drawing regions to pixels | In feature list |
| Integer zoom only, map size not set | Black bars or a cropped map on laptops | A base size such as 480 by 270 map pixels, so 4x fills 1920 by 1080 and 2x fits small laptops | In feature list (fixed map sizes); exact size open |
| 16 by 16 sprites with no zoom rule | At 8x a town covers half the screen; at 1x it hides its region | Fixed screen size for sprites; hide small settlements when zoomed out | Open |
| English place names next to invented ones | Mixed naming weakens distinct cultures | Name land and sea in the first settlers' language, English meaning in the tooltip | In feature list (culture names) |
| No save or load, no start screen | Every run starts from nothing | Save = world code + sim version + date; load = re-simulate; put the version in the code | In feature list |
| No ending | What happens at the end isn't defined | End-of-run chapter, hall of fame, a "keep watching" choice | In feature list |
| Palette, contracts and build plan files missing | "Palette only" with no pixel palette; Figma has 37 UI colors and no biome palette | Write docs/art-direction.md with the palette and docs/contracts.md with cause and importance fields | Open |
| CLAUDE.md said Opus leads Sonnet agents | You now plan DeepSeek Flash for most features | Make the hard rules, small jobs and golden run apply to whichever model writes code | Fixed: Part 4 now says the rules apply to any model |

### Watching tools a zero-player game needs

- **Auto camera (documentary mode):** moves to the biggest current event, holds, moves on. The biggest missing piece for a game you watch. Web only, M, needs the importance score (0879).
- **Importance score and chronicle throttling:** main screen shows top-tier events; the full log stays in the drawer. S core, S web.
- **Skip to next big event, and pause on big events.** S.
- **Follow a civ:** camera locks on, chronicle filters to that civ, alerts. S.
- **"Why" on every chronicle entry:** click, the map flies to the region and shows the cause chain (drought, then famine, then raid). S once the cause field exists.
- **Shareable world link:** world code, sim version and date in the URL. S.
- **Rankings panel:** top five civs by people, land and age. S.
- **Century chapter card:** shown as an overlay every 100 years. S to M.
- **Timelapse export:** GIF or video of borders over time, from the history recording. M.
- **Known-world view:** the map as one civ knows it. S once known civs exist.

### UI and UX review of the Figma screens

What works: clear hierarchy, consistent panels, keyboard hints (Space, H, /), relation badges with text and not only color, the chronicle grouped by century, and the map pin tying an event to a place.

What to fix:

1. **Small, low-contrast text.** Secondary text is about 11 to 12 px, grey, on see-through panels over a busy map. Raise the minimum to 13 px, check 4.5 to 1 contrast, make panels more solid or blur what's behind them.
2. **Colorblind risk.** Red Vaelor and green Kharun, yellow Sunmere and orange Ashkaru, blue Idrisa and purple Talveth may be hard to tell apart (judged from screenshots, not tested). Put each civ's flag beside its name in the chronicle, run the 12 colors through a simulator, offer patterned borders.
3. **Panels cover the map.** With the civ panel and the chronicle drawer both open, the selected civ can be hidden. Pan to keep it visible, and design for 1366 by 768.
4. **Speed buttons have no labels.** Name each speed with its rate, add "skip century".
5. **Missing screens:** new world setup, loading, settings (text size, colorblind mode, reduce motion), city panel, war panel (named war, sides, cause, result), end-of-run screen, the empty start.
6. **Map labels at scale.** Nine civs fit; thirty won't. Rules for which labels show at each zoom and how they avoid overlap.
7. **Names in the chronicle should be links.** Click a civ name to select it; hover an entry to highlight its region.
8. **The population chart has no scale.** Add start and end values; "×4.2" alone isn't clear. Keep the event markers.
9. **Map modes:** add Culture and Age. Age shows uneven development directly.

### Visual style and game feel

- **Test the pixel map before M1 art.** The mockup's soft hillshading and blur won't survive integer-zoom pixel art. Make one pixel-art test frame and decide how hills are shaded (two or three steps per biome).
- **Motion makes watching fun.** Borders fading instead of snapping, a ripple on founding, smoke over a burning city, armies moving between regions, ruin sprites. S each, web only once events exist.
- **Sound:** a drum when a war starts, a bell for a founding, a mute button. S.

### Scope risks

- **Building everything with a cheap model is the main risk.** Open projects in this genre die from scope, not lack of ideas: Worlds: History Simulator is on hold, and WorldSim finished its world gen but never its civ layer. Every feature adds state the golden run has to cover. You chose one full build on 19 Dec 2026, so the mitigation is build order, the story layer first, and tests green after every job.
- **The Figma file shows features ahead of the build order.** Label them before handing the file to an agent.
- **The age arc multiplies work.** Each age needs new causes of change, not only new sprites.

### The review's ranked list (impact for effort)

| # | Improvement | Type | Effort | When | Cheap-model job? | Status |
|---|---|---|---|---|---|---|
| 1 | Remove camera-based detail, or base it on importance | Tech, design | S (decision) | Now | No, a decision | Open |
| 2 | Write contracts.md (cause, importance), the pixel palette and the map size | Tech | S to M | Before M0 | No, plan with Claude | Open |
| 3 | Age per civ; replace the global age bar | Design, UI | S | M5 | Web part, yes | In feature list |
| 4 | Fix pacing: shorter ages, fast skip speed, skip to next event | Design, tech | S to M | M6 | UI part, yes | Decided (era-based ticks) |
| 5 | Event importance tiers and chronicle throttling | Feature | S | M5 | Yes, after the contract | In feature list |
| 6 | Auto camera (documentary mode) | Feature, UI | M | M6 | Yes, web only | In feature list |
| 7 | New world screen and shareable world code with version | Feature, UI | S | M1 and M6 | Yes | In feature list |
| 8 | Label Figma features by build order; add Culture and Age map modes | UI, design | S | Now | Figma edit | Open |
| 9 | End-of-run chapter and hall of fame | Feature | S | M6 | Yes | In feature list |
| 10 | Contrast, text size, colorblind check of the 12 civ colors | UI | S | M6 | Yes (CSS) | In feature list |
| 11 | Clickable names; click an event to fly to its region | UI | S | M6 | Yes | In feature list |
| 12 | Map motion: border fades, founding ripple, burning cities, ruins | Game feel | S each | M5 to M6 | Yes | In feature list |
| 13 | Missing screens: setup, settings, city, war, small laptop layout | UI | M | M6 | Design in Figma first | In feature list |
| 14 | Noisy region edges in the pixel map; sprite size rules | Tech, visual | S | M1 | Yes, with a screenshot test | Edges in list; sprite rule open |
| 15 | Names per culture; land named by its first settlers | Design | S | M3 | Yes, unit-tested | In feature list |
| 16 | Known-world view mode | Feature | S | After known civs | Yes | In feature list |
| 17 | Timelapse GIF export | Feature | M | Later | Yes | In feature list |
| 18 | Sound effects | Game feel | S | Later | Yes | In feature list |

### Using DeepSeek Flash

- **Good Flash jobs:** anything in web/ with a clear spec and a Playwright screenshot or Vitest check (map modes, panels, labels, motion effects, the share link), and small core functions with unit tests, like the name generator.
- **Not for Flash:** contract changes, the tick loop and anything else the golden run depends on, the history recording format, and decisions like fix 1. Plan those with Claude or DeepSeek Pro and review before merging.
- **Every job states** the files it may touch, the contract it follows and the test that proves it's done. The golden run has to pass.

### What the review couldn't check

- No code existed, and the docs/ folder wasn't in the project files.
- The tick speed estimate (under a millisecond for 500 regions) was not measured.
- The colorblind concerns come from screenshots, not a simulator.
- The older Ideas and Build plan docs weren't reopened, since VISION.md said it replaced them.

---

## Part 10. Player research: what players love, ask for and hate

From CIV_IDEAS.md, compiled 18 Dec 2026 from player forums, review summaries and design write-ups. Every idea here is also in Part 7 or Part 8; this part keeps the evidence and sources behind them. Its old section 6 (milestone placement) is replaced by the tags in Part 8. Vote counts and "VISION.md: covered or new" notes are as of 18 Dec; scope notes saying "Later" now mean build order.

### How to read this

**Sources.** Reddit itself was blocked for this research (reddit.com refused the fetch). Some Reddit threads were reachable through third-party mirror sites, but I left those out, because a mirror is a way round the block. So the evidence comes from:

- CivFanatics forum wishlists and design threads (Civ IV to Civ VII players).
- Paradox forum suggestion threads and official dev diaries (CK3, EU4, EU5, Victoria 3, Stellaris, Imperator).
- VaporLens, a site that summarizes Steam reviews with AI and counts how often a theme comes up. Treat its counts as rough.
- WorldBox's official suggestion board (IdeaBox), where requests are ranked by votes. Its voters are a god-game crowd who like spectacle, so weigh their votes as "what WorldBox fans want", not "what history-sim fans want".
- itch.io comments on Ages of Conflict and Worlds: History Simulator, Steam discussions, and design essays (Soren Johnson, Tynan Sylvester, Bret Devereaux's ACOUP, Caves of Qud's history paper).

Every link below is a page one of us opened on 18 Dec 2026. Section 7 lists what couldn't be checked.

**Each idea gives:**

- **What:** the mechanic in one or two lines.
- **Asked for:** where players praised or requested it, with signal strength (strong = many posters or sources, medium = a real thread, weak = one post).
- **Zero-player fit:** how it works when nobody plays.
- **VISION.md:** covered, partly covered, or new.
- **Effort and milestone:** S (a few small agent jobs), M (a real sub-feature), L (milestone-sized), XL (its own project). Milestone is M0 to M6 from the build plan, or "Later" for after v1.

---

### 1. What the research says, in one page

1. **The two worst outcomes for a watch-only game are opposites: a frozen world and a world in endless pointless war.** Civ VI players complain that AIs never conquer each other ([CivFanatics](https://forums.civfanatics.com/threads/ai-not-conquering-each-other-kills-this-game-for-me.664289/page-2)). WorldBox and Ages of Conflict players complain of non-stop war with no peace, and Songs of Syx reviewers of AI kingdoms that never fight. Wars need causes, goals and real endings.
2. **Stagnation after the peak is the top complaint about every "watch the world" game.** WorldBox gets boring "after running out of things to do" ([VaporLens](https://vaporlens.app/app/1206560/world_box_god_simulator.md)). "Game becomes boring quickly" is Ages of Conflict's top negative, with 32 mentions ([VaporLens](https://vaporlens.app/app/2186320/ages_of_conflict_world_war_simulator)). Soren Johnson's name for it is "Eternal China Syndrome": mature states that never change ([designer notes](https://www.designer-notes.com/old-world-designer-notes-7-characters/)).
3. **Players want big states held back from inside, not by arbitrary caps.** They want distance, loyalty, succession and cost that rises with size. Flat infamy timers, rubber-band resets (Civ VII ages) and scripted spawns are resented ([Paradox forum](https://admin-forum.paradoxplaza.com/forum/threads/prevent-snowballing-ensure-difficulty-scale-accordingly.1729598), [CivFanatics](https://forums.civfanatics.com/threads/how-to-repair-the-age-transition-system-not-a-civ-game-opinions-and-suggestions.697985/page-18)).
4. **Splits, civil wars and collapses are wanted again and again in Civ.** One poster nailed the only objection: "Everybody wants Civ splitting, nobody wants their Civ to be split" ([CivFanatics](https://forums.civfanatics.com/threads/am-i-only-one-whos-looking-forward-civil-war-and-civ-partition-in-civ-7.692566)). In a zero-player game that objection is gone. This is your biggest structural advantage.
5. **Characters and succession are the strongest story engine in the genre.** CK3's own design statement says so, and the dynasty sim is its most-praised feature on Steam ([dev diary 0](https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-0-the-vision.1265472), [VaporLens](https://vaporlens.app/app/1158310/crusader_kings_iii)).
6. **Watchers need to know why things happened.** Victoria 3's economy is praised and called opaque in the same breath ([VaporLens](https://vaporlens.app/app/529340/victoria_3)). A WorldBox player had to ask the forum why immortal kings "gave up" ([Steam](https://steamcommunity.com/app/1206560/discussions/0/3418808914570182207)). Dwarf Fortress fans call a third-party Legends viewer "like 70% of fun from playing DF" ([Steam](https://steamcommunity.com/app/975370/discussions/0/7529517132612540047)).
7. **History tools beat game controls for observers.** People ask for replay timelapse, a chronicle, how long a kingdom lasted, named wars with outcomes, and pin-and-follow alerts. A CK3 fan tool could not rebuild border timelapses because saves never recorded the history ([Paradox forum](https://admin-forum.paradoxplaza.com/forum/threads/tool-ck3-history-extractor.1681646/post-29651326)). Record from tick one.
8. **Late-game slowdown is the most universal complaint across CK3, EU5, Victoria 3, Stellaris, Old World, Millennia and Ara.** A Rust core with a cheap yearly tick can make "still fast at year 1000" a selling point.
9. **The "modern era" gap is real.** WorldBox's "Modern Update" request (709 votes) is marked "Not planned" ([IdeaBox](https://ideabox.featureupvote.com/)). Your later ages fill a gap nobody else is filling, but only after v1 works.
10. **"Simulate first, narrate second."** Pax Historia's AI narration is praised for its reports and criticized as "prompt engineering dressed up as a grand strategy game" because it can't keep things consistent ([review](https://www.startuphub.ai/ai-news/reviews/2026/pax-historia-review-ai-grand-strategy-game.md)). Your deterministic core is the right base.

---

### 2. My top picks, in order

These are the ideas with the best mix of player demand, fit with a zero-player sim, and low cost. Most slot into milestones you already have instead of adding new ones.

1. **A cause on every event, named wars with outcomes, and lifespans on every fallen kingdom.** It is cheap and it fixes the opacity complaint that hurts Victoria 3, Songs of Syx and WorldBox. Two WorldBox requests show the demand: kingdom lifespan in the fall event (689 votes) and war statistics (190 votes). It needs one contract change: add a `cause` field to the event format. Do that before M5 locks the golden run. **M5, S.**
2. **Record history from tick one.** Store region owner per year plus the event list. At 500 regions, 2-byte ids and 1,000 years, that's about 1 MB uncompressed, and it delta-compresses far smaller. It unlocks replay, timelapse and the "story so far" panel later. The CK3 lesson is that you can't add it afterwards. **Recording in M3 (S), viewer in M6 or Later (M).**
3. **Wars with goals and real peace terms.** Each war needs a reason (border dispute, claim, grudge, famine raid), and a peace with terms: cede regions, become a vassal, pay tribute, white peace. This answers both failure modes from finding 1. "Peace conferences and puppet states" is WorldBox's number 2 request at 3.5K votes; "War goals" has 1.7K. M3 already has border wars, so this shapes them rather than adding a system. **M3, M.**
4. **Mortal rulers and succession crises, kept light.** One ruler per civ with age, two or three traits and an heir. When the ruler dies there's a chance of a weak heir, a disputed claim, or a partition into a civil war. This is Old World's fix for "Eternal China Syndrome" and the most-praised feature of CK3. Do not build a full character sim (see section 5). **M4, M.**
5. **Strain from inside instead of caps, and collapses shaped by their cause.** Loyalty falls with travel distance to the capital and with cultural difference. Each collapse takes the shape of its cause: a treasury collapse fragments into many small states, a lost war gets carved up by the winner, a succession fight splits into two halves, a famine scatters the people. The design comes from the Rhye's and Fall / Dawn of Civilization mods ([CivFanatics](https://forums.civfanatics.com/threads/dynamic-collapses.495764/post-12435650)) and fits the structural-demographic variables already in VISION.md. **M4, M.**
6. **Each civ only knows about the civs it has met.** WorldBox's "fog of war for AI" has 1.9K votes. It makes first contact an event, keeps far-off regions developing their own way, and gives VISION.md's "contact shock" something to work with. A "known civs" set per civ is cheap. **M3, S.**
7. **Failure leaves something behind: claimants, exiles and reconquest.** A fallen kingdom leaves ruins, a claimant line, and a memory of its old core that later states may try to reclaim. Tynan Sylvester's "elastic failure" idea ([GDC talk notes](https://lilys.ai/notes/1141351)) and the CK3 complaint that broken realms "never reform" ([Paradox forum](https://admin-forum.paradoxplaza.com/forum/threads/the-game-cant-be-cutthroat-if-ai-characters-are-never-cut-throat.1721351/latest)) both point here. It connects to your Memory pressure. **M4 or M5, M.**
8. **Era names from the world's state, and an automatic chapter every century.** Dwarf Fortress names ages from what's in the world ("The Age of Two Dragons") and lets them slip backwards ([DF wiki](https://dwarffortresswiki.org/index.php/Ages)). A century chapter would give a few lines on what changed, a map snapshot and the largest realms. That's the format of the much-loved hands-off "history of the world" write-ups on the Paradox forum ([thread](https://forum.paradoxplaza.com/forum/threads/a-history-of-the-world-according-to-paradox-a-hands-off-aar-part-two.652244/)). Those write-ups are your product, done by hand. **M5, S to M.**
9. **One contact network that carries tech, faith and plague.** Instead of separate systems, each link between regions (trade, migration, war) spreads technology, religion and disease. CivFanatics players asked for trade that carries "Technologies, Peoples, Religious, Civic and Social influences and Plagues" ([thread](https://forums.civfanatics.com/threads/how-important-should-be-trade-routes-in-civ7-and-how-should-they-work.679860/latest)), and EU5 spreads plague through trade. Doing diffusion and plague over contact edges in M4 is cheap. Proper trade routes stay Later. **M4 (S) for diffusion and plague, Later (M) for routes.**
10. **Knowledge can be lost.** When a state collapses or its cities burn, it loses tech levels that neighbors may still hold, and regains them through contact. "Books Should Transfer Tech Knowledge Too" has 88 votes, with a commenter wanting lost libraries to set a culture back ([IdeaBox](https://ideabox.featureupvote.com/suggestions/626977/comment/698888)). VISION.md has dark ages under Later. This is a small version that also fights stagnation. **M4 or M5, S.**

**Why these and not the flashier ones:** each one makes M3 to M5 more watchable or more readable. The real risk named in VISION.md is "not fun to watch by M4", and every pick above is a tuning or readability tool for that moment.

---

### 3. The full catalogue, by system

#### 3.1 Geography and climate

- **Climate that follows physics: rain shadows, rivers following drainage, sensible biomes.**
  - Asked for: the long-loved PerfectWorld map script for Civ IV is praised for "the way climates are generated" and its rivers ([CivFanatics](https://forums.civfanatics.com/threads/map-script-perfectworld-py.239982/)). Medium.
  - Zero-player fit: high, since geography is the first cause of everything.
  - VISION.md: covered (M1, mapgen4 wind model, O'Leary pipeline). M1, already planned.
- **World settings sliders: landmass count, world age, temperature, sea level.**
  - Asked for: Civ VII players want these, plus less "striped" biomes ([CivFanatics](https://forums.civfanatics.com/threads/from-the-devs-improved-map-generation.699994/latest)). Medium.
  - Zero-player fit: high. It's the one place a watcher makes choices, before the run starts.
  - VISION.md: new. It also answers the open question "one continent or islands". M1 to M6, S.
- **Reject and regenerate bad worlds.**
  - Asked for: Dwarf Fortress does it ([DF wiki](https://www.dwarffortresswiki.org/index.php/World)).
  - VISION.md: in the research section, not in the milestone checks. M1, S. Add it to the M1 check.
- **Maps that aren't empty: tribes, nomads and independents hold the frontier.**
  - Asked for: Civ VII has "too much open space" ([CivFanatics](https://forums.civfanatics.com/threads/civ-vii-post-mortem-crafting-a-redemption-arc.699434/page-9)). "Nomads" has 842 votes on IdeaBox. Medium to strong.
  - Zero-player fit: high. Steppe nomads are also the military frontier in Turchin's model, already in VISION.md.
  - VISION.md: partly covered (tribes, military frontiers). New: nomads and herders as their own kind of society. M2 to M3, M.
- **Resources that run out or appear, and droughts or floods that can empty a city.**
  - Asked for: one detailed CivFanatics post ([thread](https://forums.civfanatics.com/threads/ideas-for-the-perfect-4x-historical-game.654805/post-15665896)). Weak.
  - Zero-player fit: good for drought (it's scarcity). Depletion matters more in later ages.
  - VISION.md: drought is in M4 scarcity, and climate eras and disasters are under Later. M4 for drought (already planned), Later for depletion.

#### 3.2 Population and culture

- **Every region holds a population with a culture and faith, so places can be mixed.**
  - Asked for: EU5's pop system is praised for making it "feel more like a world simulator" ([PCGamesN](https://www.pcgamesn.com/europa-universalis-5/dev-diary-pops)). Civ players ask for ethnic and religious identity per population ([CivFanatics](https://forums.civfanatics.com/threads/describe-your-perfect-civ7.673150)). Strong.
  - Zero-player fit: high. Mixed regions are where revolts, conversions and migrations come from.
  - VISION.md: partly covered (culture drift, migrations). It doesn't say a region can hold more than one culture. Decide this before M3 fixes the data layout. Use a few culture shares per region, not individual people. M3 to M4, M.
- **Slow, believable assimilation and conversion.**
  - Asked for: Victoria 3 dev diary 47 gives numbers you can borrow. The base rate is 0.2% a month, nobody assimilates in their homeland, and an oppressive state still takes about 18 years to assimilate half a minority ([dev diary](https://paradoxinteractive.com/games/victoria-3/news/dev-diary-47-conversion-and-assimilation)). Design reference.
  - VISION.md: new. Later (once there's a culture share per region), S.
- **Civs earn traits from their own history.**
  - Asked for: a nation becomes "peaceful" after long peace, "martial" after centuries of war ([itch post](https://itch.io/post/6523178)). The developer said "some of these I can already see working quite well." Weak but well received.
  - Zero-player fit: very high. Identity grows out of what happened, which is your whole pitch.
  - VISION.md: new. M4 to M5, S.
- **Cultures built from parts that can split and blend.**
  - Asked for: CK3 cultures have ethos, heritage, language, aesthetics and traditions, and can diverge or form hybrids ([dev diary 79](https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-79-an-update-on-cultures.1495786)). Players still say "cultures play almost no role" in practice ([Paradox forum](https://forum.paradoxplaza.com/forum/threads/honest-opinion-from-a-ckii-fan.1452172/)). The lesson is that a culture needs to change behavior, not just labels.
  - VISION.md: partly covered (culture drift, Axelrod copying). Later, M.
- **Keep identity continuous: names and lineages carry on through change.**
  - Asked for: Humankind's culture switching is praised as innovative (49 mentions) and mocked as "a costume party where everyone changes disguises every 15 minutes" ([CivFanatics](https://forums.civfanatics.com/threads/maybe-my-biggest-gripe-about-the-game-is.672721/post-16145574)). Civ VII's age changes broke continuity badly enough that Firaxis added a single-civ option ([PC Gamer](https://www.pcgamer.com/games/strategy/civilization-7s-game-changing-update-was-personally-challenging-for-its-creative-director-as-being-able-to-play-as-a-single-civ-wasnt-part-of-the-original-vision/)). Strong.
  - Zero-player fit: critical. The watcher's only attachment is to "this people".
  - VISION.md: partly covered (old city names linger). This is a rule, not a feature: never swap a civ's identity in one step, and always log why it changed. No cost.

#### 3.3 Religion and ideas

- **Religion as something that happens, not something a ruler builds.** It arises, spreads through contact like a contagion, splits into sects, and dies out. States pick a state faith.
  - Asked for: "religion operating more like a virus, spreading and adapting" ([CivFanatics](https://forums.civfanatics.com/threads/what-if-religions-couldnt-be-controlled-only-welcomed-or-suppressed.698907)). "Make religions something that emerge from beyond the player's control" ([CivFanatics](https://forums.civfanatics.com/threads/describe-your-perfect-civ7.673150)). Medium.
  - Zero-player fit: perfect, since nobody is in control anyway.
  - VISION.md: covered as an idea under Later (religions, the SIR-style spread model in research). Later, M.
- **New faiths born in hard times.**
  - Asked for: a famine, plague or conquest raises the chance of a new cult ([CivFanatics](https://forums.civfanatics.com/threads/no-more-specific-cases-more-principles.684609)). Weak, but cheap and story-rich.
  - VISION.md: new. Later, S once religion exists.
- **Schism as a crisis that causes revolts.**
  - Asked for: same "virus" thread. Medium.
  - VISION.md: partly covered (sects, holy wars). Later, S.
- **What to avoid:** missionary spam and religious "victory". CivFanatics players dislike sending "waves of apostles across the ocean" and prefer Civ IV's shared religions that "shaped alliances and conflicts" ([thread](https://forums.civfanatics.com/threads/what-do-we-think-of-religion-in-civ-vi.666703)).

#### 3.4 Economy and trade

- **A contact network that carries goods, tech, people, faith and plague.** See top pick 9.
  - Asked for: CivFanatics trade thread, medium. EU5 plague through trade, dev diary.
  - VISION.md: partly covered (catching up through trade, trade routes Later). Diffusion over contact links in M4 (S), proper routes Later (M).
- **Plague that follows trade and hits crowded cities hardest.**
  - Asked for: EU5 pops dev diary ([PCGamesN](https://www.pcgamesn.com/europa-universalis-5/dev-diary-pops)). Design reference.
  - VISION.md: plague is in M4. New: tie it to contact links and city size. M4, S.
- **Markets that form and dissolve, plus production chains.**
  - Asked for: EU5's simulation depth is praised ([scanlines](https://scanlines.substack.com/p/my-first-125-hours-of-europa-universalis)). Ara's crafting has 60 positive mentions, but 23 call it work ([VaporLens](https://vaporlens.app/app/2021880/ara_history_untold_anniversary_edition)). Victoria 3 is called opaque.
  - Zero-player fit: low for v1. A watcher can't see a production chain, and it costs a lot of compute. See section 5.
  - VISION.md: money and trade under Later. Later, L.
- **Taxes and treasury as the state's health bar.**
  - Asked for: implied by structural-demographic theory and the strain requests. A broke state loses legitimacy.
  - VISION.md: covered (treasury in the SDT variables). M4, S.

#### 3.5 Technology and knowledge

- **Ideas spread from neighbors, and a tech is cheaper once a contact has it.**
  - Asked for: CivFanatics, weak, because "science-focused Civs are always OP" ([wishlist p5](https://forums.civfanatics.com/threads/civ-7-feature-wishlist-whether-reasonable-or-not.690099/page-5)).
  - VISION.md: covered (catching up, map shape matters). M4, already planned.
- **Knowledge loss and dark ages.** See top pick 10. VISION.md: under Later. Pull a small version forward to M4 or M5, S.
- **Progress in tiers, so the middle and late game get new loops.**
  - Asked for: "Improved gameplay loop via tiered progression" has 169 votes ([BugBox](https://bugbox.featureupvote.com/suggestions/625953/comment/697924)). It says WorldBox's loop "has shifted to the early game." Medium.
  - VISION.md: covered by the age arc. The lesson is that each age needs new causes of change, not just new sprites. Make the M5 check test for that: did something new happen in each age?
- **Techs with downsides.** Gunpowder makes castles obsolete, guilds unsettle nobles, writing creates a scribe elite.
  - Asked for: a Paradox thread asking that difficulty grow with power ([forum](https://admin-forum.paradoxplaza.com/forum/threads/prevent-snowballing-ensure-difficulty-scale-accordingly.1729598)). Medium.
  - Zero-player fit: high. Progress itself destabilizes.
  - VISION.md: new. Later, S per tech.
- **Big changes that favor small or new states.** Industrialization "is EASIER to perform if you are SMALLER" ([CivFanatics](https://forums.civfanatics.com/threads/how-would-you-solve-the-snowballing-endgame-problem.672991/post-16153270)).
  - VISION.md: partly covered (resources decide who industrializes). Later (industrial age).

#### 3.6 Politics and succession

- **Mortal rulers, heirs and succession crises.** See top pick 4.
  - Asked for: CK3 and Old World praise; Civ players ask for it. Strong.
  - VISION.md: partly covered (royal marriages and great people are under Later; rulers aren't in v1). M4, M.
- **Succession laws that can partition a realm.**
  - Asked for: CK3's partition rules (dev diary 17). Players argue partition is a "poorly designed blunt instrument" but want real Charlemagne-style breakups ([Paradox forum](https://forum.paradoxplaza.com/forum/threads/yet-another-partition-gripe.1478811/post-27605842)). Medium and split.
  - Zero-player fit: very high. Nobody loses their kingdom, the watcher just gets a story.
  - VISION.md: partly covered ("split when too big" in M3). New: splits with a cause, like an heir's share or a rebel duke. M4, S on top of rulers.
- **Loyalty falls with distance and cultural difference.**
  - Asked for: CivFanatics wants loyalty from "pre-existing Culture, distance in travel time to the Seat of Power" ([wishlist p15](https://forums.civfanatics.com/threads/civ-7-feature-wishlist-whether-reasonable-or-not.690099/page-15)). Paradox players want large realms to decay ([forum](https://admin-forum.paradoxplaza.com/forum/threads/please-implement-some-kind-of-decay-system-for-empires-and-large-realms.1262633)). In EU5 control falls with distance and terrain ([Tobold](https://tobolds.blogspot.com/2025/11/history-in-eu5.html)). Strong.
  - VISION.md: covered as "overreach". This gives it a concrete formula: travel cost (from your map) times cultural distance.
  - M3 to M4, S.
- **Collapse shaped by its cause.** See top pick 5. VISION.md: partly covered. M4, M.
- **When the capital falls, the state moves its capital instead of vanishing.**
  - Asked for: "with a heavy penalty" ([itch post](https://itch.io/post/6523178)). Developer receptive.
  - VISION.md: new. M3, S.
- **Government types that change over time.**
  - Asked for: "Different government types" has 748 votes on IdeaBox. A detailed proposal says civs lack "more reasons to rise, split, collapse, or change over time" ([proposal](https://res.cloudinary.com/featureupvote/raw/upload/v1781353502/Worldbox_Statecraft_Update_Proposal_raljye.txt)). Strong.
  - VISION.md: covered under Later, each with its own way to collapse.
  - For v1, tribe, chiefdom, kingdom and empire can just be the size-and-age stage of a civ (S, M3 to M5). Full types come Later (M).
- **Broken realms try to reunite.** Claimants and "restore the old kingdom" wars. See top pick 7.
  - VISION.md: new, close to the Memory pressure. M4 to M5, M.
- **Rebels can join another kingdom or win their own state.**
  - Asked for: "Allow rebel villages to join a different kingdom" has 1.1K votes, "Better rebellions" 1.5K ([IdeaBox](https://ideabox.featureupvote.com/)). Strong.
  - VISION.md: partly covered (revolutions, under Later). M4, S.
- **Vassals and factions.**
  - Asked for: 856 votes on IdeaBox, and CK3 is built on vassals.
  - VISION.md: partly covered (puppets via peace terms in pick 3). Full vassal politics Later, M.

#### 3.7 Diplomacy and war

- **Wars with goals and real peace terms.** See top pick 3. Strong. M3, M.
- **A temperament per civ that stays consistent.**
  - Asked for: "I want the opponent to pursue a goal consistently" ([CivFanatics](https://forums.civfanatics.com/threads/do-you-want-an-ai-that-can-make-reasoned-choices.675996)). Victoria 3's AI uses "Boldness (a random-but-predictable trait)" ([dev diary 59](https://www.paradoxinteractive.com/games/victoria-3/news/victoria-3-dev-diary-59-ai)). Medium.
  - Zero-player fit: high. Watchers read personality into consistent behavior.
  - VISION.md: new. M3, S. It can be seeded from the culture and drift with history traits.
- **Grudges and treaties remembered for generations.**
  - Asked for: Old World carries grudges over to heirs ([designer notes](https://www.designer-notes.com/old-world-designer-notes-7-characters/)).
  - VISION.md: covered (the Memory pressure). M4, already planned.
- **Coalitions against a rising power, limited to neighbors who are actually threatened.**
  - Asked for: EU4 is praised as "one of the best interstate anarchy simulators" ([ACOUP](https://acoup.blog/2021/05/07/collections-teaching-paradox-europa-universalis-iv-part-ii-red-queens/)). But players dislike coalitions that feel "external and arbitrary" and want them to depend on context ([Paradox forum](https://admin-forum.paradoxplaza.com/forum/developer-diary/dev-diary-11-stopping-the-snowball.896247/page-5)). Medium.
  - VISION.md: partly covered (alliances under Later). M4 or Later, M.
- **Random war targets over "attack the weakest".**
  - Asked for: the GUARD replication of Turchin found that "attack the weakest neighbour" fits real history worse than random attacks. That's already in VISION.md's research section.
  - Reminder for M3: don't make the AI too clever.
- **Armies as abstract strength per front, not units on tiles.**
  - Asked for: Civ players prefer stacks to "one unit per tile" ([CivFanatics](https://forums.civfanatics.com/threads/why-is-civ4-still-the-best-civ-game.677427/latest)), and want supply, attrition and seasons. Civ's tile combat is also why its AI fails ([thread](https://forums.civfanatics.com/threads/why-civ-6s-ai-sucks.646173/)). Medium.
  - Zero-player fit: high. Abstract strength is cheap and keeps the AI from looking stupid.
  - VISION.md: not specified. Decide this in M3. Show armies as 8x8 markers moving between regions. M3, M.
- **Big named battles as set pieces.**
  - Asked for: Ages of Conflict players want to track "Armies moving and their HP" ([itch](https://jokupelle.itch.io/ages-of-conflict/comments?before=6)). Medium.
  - VISION.md: new. Log the decisive battle of each war by name. M5, S.

#### 3.8 Migration, disasters and collapse

- **Nomad waves from the steppe edge.** See 3.1. M2 to M4, M.
- **Failure that leaves ruins, exiles and claimants.** See top pick 7. Ruins are under Later in VISION.md; exiles and claimants are new.
- **Migration after war or famine, mixing cultures.**
  - Asked for: covered in VISION.md under Later. It becomes cheap once regions hold culture shares (3.2). M4 to Later, M.
- **Plague, drought and famine as pressures, not scripted disasters.**
  - Asked for: Civ players want disasters and golden or dark ages "triggered by conditions rather than a cycle" ([wishlist p5](https://forums.civfanatics.com/threads/civ-7-feature-wishlist-whether-reasonable-or-not.690099/page-5)). Medium.
  - VISION.md: covered (scarcity, plague in M4, golden and dark ages under Later). M4, already planned. Make each one's odds depend on conditions such as crowding, contact and climate.
- **Rare great crises that grow more likely over time.**
  - Asked for: Stellaris end-game crises, Fallen Empires and the "War in Heaven" are much loved ([dev diary 30](https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-30-late-game-crises.921629/post-21007473), [dev diary 43](https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-43-the-fallen.965642/post-21841457)). They fall flat when the AI doesn't react ([Steam](https://steamcommunity.com/app/281990/discussions/0/1694922980051049335/)). Strong.
  - Zero-player fit: mixed. A scripted invader clashes with "history that feels earned". The historical version is emergent: a great plague, a steppe confederation, a climate shock. Their odds rise from conditions, and neighbors must react.
  - VISION.md: partly covered (disasters, climate eras under Later). Later, M. See section 5.

#### 3.9 Chronicle and storytelling

- **A cause on every event.** See top pick 1. M5, S. Needs a contract change.
- **Named wars with an after-action summary.**
  - Asked for: 190 votes, to give "more life to the nameless wars" ([IdeaBox](https://ideabox.featureupvote.com/suggestions/255235/war-statistics)).
  - VISION.md: new. M5, S.
- **How long each kingdom lasted.**
  - Asked for: 689 votes, the top UI request ([IdeaBox UI tag](https://ideabox.featureupvote.com/?tag=UI)).
  - VISION.md: new. M5, S.
- **A history page per kingdom and ruler.**
  - Asked for: 152 votes, including "how a rebellion developed into a great kingdom" ([IdeaBox](https://ideabox.featureupvote.com/suggestions/256018/comment/375227)).
  - VISION.md: covered (M6, "click a civ or city for its story so far").
- **Era names from the world's state, plus century chapters.** See top pick 8. M5, S to M.
- **Pick events, then explain them afterwards, using templates that reuse earlier facts.**
  - Asked for: Caves of Qud ([paper](https://pcgworkshop.com/archive/grinblat2017subverting.pdf)) and Epitaph ([blog](https://mkremins.github.io/blog/history-generation-epitaph)). Design reference.
  - VISION.md: covered for chronicle text. Use it only for flavour text. Real causes should come from the sim (pick 1).
- **Story arcs from chained odds: each event shifts the odds of the next.**
  - Asked for: CultGame's episodes apply "fixed weight changes of future episode selections" ([devlog](https://bucephalus.itch.io/cultgame/devlog/773973/procedurally-generated-world-history-in-cultgame)). Design reference.
  - Zero-player fit: good. It's the cheap version of a drama director.
  - VISION.md: new. M4 tuning, S.
- **A pacing director, RimWorld-storyteller style.** Tension, then breathing room, then tension again.
  - Asked for: RimWorld's Cassandra, Phoebe and Randy ([wiki](https://rimworldwiki.com/wiki/AI_Storytellers)). A CivFanatics request for an AI "game director" that challenges the leader ([thread](https://forums.civfanatics.com/threads/how-would-you-solve-the-snowballing-endgame-problem.672991/post-16153270)). Pushback in the same thread: "Punisher mechanics are not fun for many players." Medium.
  - Zero-player fit: mixed. See section 5. Use it only as a tuning tool if M4 is dull, and only to nudge the timing of natural pressures. It should never spawn things.
  - VISION.md: new. After M4 if needed, M.
- **One-sided histories and myths that change.** VISION.md: covered, Later. No new evidence either way.
- **Hall of fame instead of a winner: greatest realms, longest dynasties, bloodiest wars.**
  - Asked for: "No victory conditions at all, just Fame from great achievements" ([CivFanatics](https://forums.civfanatics.com/threads/ideas-for-the-perfect-4x-historical-game.654805/post-15665896)). CK3 players ask for a hall of fame and legacy summary ([Paradox forum](https://forum.paradoxplaza.com/forum/threads/map-timelaps.1272381)). Medium.
  - Zero-player fit: high. It gives a run an ending you can screenshot.
  - VISION.md: new. M6, S.

#### 3.10 Observer UI and tools

- **Replay timelapse of borders.**
  - Asked for: Civ's end-of-game replay was missed when Civ VI dropped it, and a mod brought it back ([PCGamesN](https://www.pcgamesn.com/civilization-vi/mod-endgame-replay)). Paradox players ask for it with no one opposed ([forum](https://admin-forum.paradoxplaza.com/forum/threads/suggestion-end-game-playback.701665/latest)). Ages of Conflict's developer said it would "require too many resources" ([itch](https://jokupelle.itch.io/ages-of-conflict/comments?after=845)). Strong.
  - VISION.md: covered under Later (timeline scrubber). Pick 2 makes it cheap. M6 or Later, M.
- **Pin a civ or ruler and get alerts about it.**
  - Asked for: a CK3 mod exists for this ([forum](https://forum.paradoxplaza.com/forum/threads/mod-war-alerts-customisable-war-notifications.1435936/)).
  - VISION.md: covered under Later (follow camera, event alerts). M6, S.
- **Map modes: culture, faith, tech level, alliances, occupation, names on the map.**
  - Asked for: Worlds: History Simulator has culture and tech overlays ([itch](https://drtardigrade.itch.io/worldhistorysim)). Ages of Conflict players ask for occupation, names and alliance modes ([itch](https://jokupelle.itch.io/ages-of-conflict/comments?after=845)). Medium.
  - VISION.md: new. M6, S each. Fits the typed-array contract well.
- **Filterable legends browser.** An encyclopedia of civs, rulers, wars and places, cross-linked.
  - Asked for: Dwarf Fortress Legends and fan viewers, which add war and battle graphs ([DF wiki](https://dwarffortresswiki.org/Utility:Legends_viewer), [LegendsViewer-Next](https://newreleases.io/project/github/Kromtec/LegendsViewer-Next/release/v1.1.0)). Strong among DF players.
  - VISION.md: partly covered (click for story). Full browser Later, L. Watch save size: DF's export reaches 1 GB on big worlds ([DF wiki](https://dwarffortresswiki.org/legends)).
- **"Why" panels and clear overviews.**
  - Asked for: unclear, cluttered UI is a top complaint for Civ VII, Old World, Songs of Syx and EU5 ([VaporLens: Songs of Syx](https://vaporlens.app/app/1162750/songs_of_syx.md), [VaporLens: Civ VII](https://vaporlens.app/app/1295660/sid_meiers_civilization_vii)). Strong.
  - VISION.md: partly covered (Figma panels). M6, S once events carry causes.
- **Stats graphs.** VISION.md: covered under Later. CK3 fan tools and DF viewers show demand. M6 or Later, S.

#### 3.11 Modding and setup

- **Content as data files: ages, tech, cultures, names.**
  - Asked for: Unciv's moddable design ([GitHub](https://www.Github.com/yairm210/Unciv)). Civ IV is still called the best largely because of mods ([CivFanatics](https://forums.civfanatics.com/threads/why-is-civ4-still-the-best-civ-game.677427/latest)). Strong.
  - VISION.md: noted in research (Unciv). Cheap if decided early, expensive to retrofit. Keep tech and age tables in data from M4. Later for real mod loading, M.
- **Scenario and map editor, saved world templates.**
  - Asked for: Ages of Conflict reviews mention its scenario editor 46 times and map and flag editor 24 times ([VaporLens](https://vaporlens.app/app/2186320/ages_of_conflict_world_war_simulator)). Strong.
  - Zero-player fit: good if it's only used before the run (setup, not play).
  - VISION.md: new. Later, L.

#### 3.12 Performance

- **Stay fast late in the run.**
  - Asked for: late-game slowdown is a top complaint for CK3, EU5, Victoria 3, Stellaris, Old World, Millennia and Ara. Strong.
  - VISION.md: partly covered (less detail far away, 200 regions at the fastest speed in M6). New: add a check that tick time at year 1,000 with peak civ count stays within, say, 1.5 times the tick time at year 100. M6, S.

---

### 4. Player complaints to design against

These are failures, each with a check an agent can run.

| Failure | Who suffers from it | How to guard against it |
|---|---|---|
| The world freezes: no conquests, no splits | Civ VI, Ages of Conflict | Across 10 seeds over 1,000 years, the number of civs and the borders keep changing every century |
| Endless war with no peace | WorldBox, Ages of Conflict | Wars end with terms. Average war length and peace length both fall in a set band |
| One civ eats the map | Ages of Conflict, EU4 late game | The largest civ's share of land stays below a cap on most seeds, through strain, never a hard rule |
| Stagnation after the peak | WorldBox, "Eternal China Syndrome" | Every century has at least one big event per continent |
| Things happen without a visible reason | Victoria 3, Songs of Syx, WorldBox | Every logged event carries a cause |
| Identity whiplash | Humankind, Civ VII | A civ's name and culture never change in one step without a logged reason |
| Late-game slowdown | Most Paradox games, Old World, Ara | Year-1,000 tick time check (3.12) |
| A dumb AI exposed by detailed combat | Civ V and VI | Abstract armies and random-ish targets |

---

### 5. Ideas that clash with zero-player design, or are scope traps

Be careful with these even though players ask for them loudly.

- **God powers and nudges.** WorldBox's whole identity, and most of its top requests (walls 4.2K, sea update 3K, mounts 2.8K, bridges 2.6K) are about texture and spectacle for a god game. VISION.md already cut nudges, and that's right. Borrow the visual ideas only if they're cheap sprites, for example walls on walled towns, which you already plan.
- **AI narration with a language model, as in Pax Historia.** It breaks determinism (same seed, same history), needs a network, and reviewers say it can't stay consistent. If you ever add it, use it only to rephrase events the sim already decided, and keep it optional.
- **A full character sim for everyone, CK3 style.** Ultima Ratio Regum's author fully simulates only a few hundred key actors at once (VISION.md, research section). One ruler and one heir per civ gives most of the story for a tiny fraction of the cost.
- **Production chains and markets in v1.** Victoria 3's best system is also its most opaque, and Victoria 3 and EU5 both slow down late. A watcher can't see a production chain on a pixel map. Wait for the industrial age.
- **Scripted crises.** Stellaris crises work because a player is there to feel threatened. In a history sim a scripted invader breaks "history that feels earned". Use emergent crises whose odds rise from conditions.
- **A drama director that fights the sim.** RimWorld's storytellers work because RimWorld is a game about suffering on purpose. Here, a director that spawns plagues to make things exciting turns your history into a TV script. Keep it to timing nudges, and only if M4 is dull.
- **Hard anti-snowball rules and resets.** Civ VII's age resets are resented as a rubber band. Use strain instead.
- **Infinite or huge maps.** 1.6K votes on IdeaBox, but they cost directly against your 200 to 500 region target.
- **Unit-level combat.** Civ's own AI can't handle it. Abstract strength is enough to watch.
- **A full Wikipedia-style encyclopedia in v1.** It's loved, but it's an L-sized feature with save-size risks. Get the data recorded (pick 2) and build the browser later.
- **Worlds: History Simulator as a warning.** It was rated 4.4 out of 5 and is now "on hold". Diplomacy, government forms and its history log viewer were planned but never shipped ([itch](https://drtardigrade.itch.io/worldhistorysim)). WorldSim (RyanBabij) got the world gen done and not the civ layer. The common failure in this genre is scope, not ideas.

---
### 7. What I couldn't verify

- **Reddit:** reddit.com refused the fetch, so no Reddit thread is cited. Reddit mirror sites were reachable, but I left them out on purpose. Reddit opinion probably matches the forums here, but that's an assumption.
- **VaporLens counts** are an AI summary of Steam reviews, not raw counts. Use them as direction, not as numbers.
- **Some CivFanatics and designer-notes pages** came from the fetch tool's stored copy, dated Oct to Dec 2026, so recent replies may be missing.
- **The Paradox "stopping the snowball" dev diary** (dev diary 11) doesn't name its game on the pages read. Posters refer to CK2.
- **Not covered:** Civ IV and RimWorld Steam review summaries (no page found), Hearts of Iron IV, Ultima Ratio Regum beyond what's in VISION.md, and Songs of Syx beyond its review summary.
- **Vote counts** on IdeaBox are as shown on 18 Dec 2026 and keep changing.
- **The 1 MB history estimate** in pick 2 is my own arithmetic, not measured.

### 8. All sources read

**CivFanatics forums**
- https://forums.civfanatics.com/threads/civ-7-feature-wishlist-whether-reasonable-or-not.690099 (pages 1, 5, 15)
- https://forums.civfanatics.com/threads/ideas-for-the-perfect-4x-historical-game.654805/post-15665896
- https://forums.civfanatics.com/threads/no-more-specific-cases-more-principles.684609
- https://forums.civfanatics.com/threads/splitting-of-civilizations.690361
- https://forums.civfanatics.com/threads/am-i-only-one-whos-looking-forward-civil-war-and-civ-partition-in-civ-7.692566
- https://forums.civfanatics.com/threads/how-would-you-solve-the-snowballing-endgame-problem.672991/post-16153270
- https://forums.civfanatics.com/threads/the-core-of-4x-games-boring-endgame-problem-a-short-essay-about-rapidly-increasing-complexity.677400/
- https://forums.civfanatics.com/threads/the-4x-problem-of-snowballing.621076
- https://forums.civfanatics.com/threads/things-you-dont-want-to-see-in-civ7-and-its-expansions.690121/page-2
- https://forums.civfanatics.com/threads/maybe-my-biggest-gripe-about-the-game-is.672721/post-16145574
- https://forums.civfanatics.com/threads/why-is-old-world-currently-sitting-on-mixed-ratings-on-steam.678130
- https://forums.civfanatics.com/threads/ai-not-conquering-each-other-kills-this-game-for-me.664289/page-2
- https://forums.civfanatics.com/threads/do-you-want-an-ai-that-can-make-reasoned-choices.675996
- https://forums.civfanatics.com/threads/why-civ-6s-ai-sucks.646173/
- https://forums.civfanatics.com/threads/dynamic-collapses.495764/post-12435650
- https://forums.civfanatics.com/threads/poll-did-you-like-the-new-era-system-overall.695457/page-2
- https://forums.civfanatics.com/threads/how-to-repair-the-age-transition-system-not-a-civ-game-opinions-and-suggestions.697985/page-18
- https://forums.civfanatics.com/threads/civ-vii-post-mortem-crafting-a-redemption-arc.699434/page-9
- https://forums.civfanatics.com/threads/describe-your-perfect-civ7.673150
- https://forums.civfanatics.com/threads/how-important-should-be-trade-routes-in-civ7-and-how-should-they-work.679860/latest
- https://forums.civfanatics.com/threads/what-if-religions-couldnt-be-controlled-only-welcomed-or-suppressed.698907
- https://forums.civfanatics.com/threads/diplomacy-improvements-more-unique-ai-behavior-and-realistic-relationships.666810
- https://forums.civfanatics.com/threads/what-do-we-think-of-religion-in-civ-vi.666703
- https://forums.civfanatics.com/threads/from-the-devs-improved-map-generation.699994/latest
- https://forums.civfanatics.com/threads/map-script-perfectworld-py.239982/
- https://forums.civfanatics.com/threads/no-replay-at-the-end.603020
- https://forums.civfanatics.com/threads/why-is-civ4-still-the-best-civ-game.677427/latest

**Paradox forums and dev diaries**
- https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-0-the-vision.1265472
- https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-17-governments-vassal-management-laws-and-raiding.1352640
- https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-79-an-update-on-cultures.1495786
- https://admin-forum.paradoxplaza.com/forum/threads/the-game-cant-be-cutthroat-if-ai-characters-are-never-cut-throat.1721351/latest
- https://forum.paradoxplaza.com/forum/threads/honest-opinion-from-a-ckii-fan.1452172/
- https://forum.paradoxplaza.com/forum/threads/yet-another-partition-gripe.1478811/post-27605842
- https://admin-forum.paradoxplaza.com/forum/threads/please-implement-some-kind-of-decay-system-for-empires-and-large-realms.1262633
- https://admin-forum.paradoxplaza.com/forum/developer-diary/dev-diary-11-stopping-the-snowball.896247/page-5 (and page 9)
- https://admin-forum.paradoxplaza.com/forum/threads/prevent-snowballing-ensure-difficulty-scale-accordingly.1729598
- https://admin-forum.paradoxplaza.com/forum/threads/do-not-prevent-world-conquest.1744900/latest
- https://admin-forum.paradoxplaza.com/forum/threads/ai-still-very-unbalanced.1735183
- https://admin-forum.paradoxplaza.com/forum/threads/now-that-imperator-rome-is-officially-in-legacy-what-were-the-flaws-of-the-game-that-could-have-been-fixed.1535510/post-28373201
- https://admin-forum.paradoxplaza.com/forum/threads/what-gameplay-mechanics-to-prevent-late-game-boredom-avoiding-just-being-a-map-painting-exercise-of-whole-world.1728406/post-30168658
- https://admin-forum.paradoxplaza.com/forum/threads/is-map-painting-a-core-identity-of-europa-universalis.1492888/latest
- https://admin-forum.paradoxplaza.com/forum/threads/what-victoria-2-stuff-are-you-missing.1734660/post-30284868
- https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-30-late-game-crises.921629/post-21007473
- https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-261-challenge-accepted.1538708/post-28425437
- https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-43-the-fallen.965642/post-21841457
- https://forum.paradoxplaza.com/forum/threads/stellaris-empires-never-vote-to-declare-fallen-empire-a-crisis-while-they-are-being-destroyed-by-them-in-a-total-war.1664895/
- https://forum.paradoxplaza.com/forum/threads/a-history-of-the-world-according-to-paradox-a-hands-off-aar-part-two.652244/
- https://admin-forum.paradoxplaza.com/forum/threads/watching-ai-vs-ai-replays.1714309
- https://forum.paradoxplaza.com/forum/threads/mod-war-alerts-customisable-war-notifications.1435936/
- https://admin-forum.paradoxplaza.com/forum/threads/suggestion-end-game-playback.701665/latest
- https://forum.paradoxplaza.com/forum/threads/map-timelaps.1272381
- https://admin-forum.paradoxplaza.com/forum/threads/tool-ck3-history-extractor.1681646/post-29651326
- https://admin-forum.paradoxplaza.com/forum/developer-diary/victoria-3-dev-diary-115-graveyard-of-empires.1674107
- https://paradoxinteractive.com/games/victoria-3/news/dev-diary-47-conversion-and-assimilation
- https://www.paradoxinteractive.com/games/victoria-3/news/victoria-3-dev-diary-59-ai

**Steam review summaries (VaporLens)**
- Civ V https://vaporlens.app/app/8930/sid_meiers_civilization_v , Civ VI https://vaporlens.app/app/289070/sid_meiers_civilization_vi , Civ VII https://vaporlens.app/app/1295660/sid_meiers_civilization_vii
- Humankind https://vaporlens.app/app/1124300/humankind™ , Old World https://vaporlens.app/app/597180/old_world , Millennia https://vaporlens.app/app/1268590/millennia.md , Ara https://vaporlens.app/app/2021880/ara_history_untold_anniversary_edition
- CK3 https://vaporlens.app/app/1158310/crusader_kings_iii , Victoria 3 https://vaporlens.app/app/529340/victoria_3 , EU5 https://vaporlens.app/app/3450310/europa_universalis_v , Stellaris https://vaporlens.app/app/281990/stellaris/stats/details
- WorldBox https://vaporlens.app/app/1206560/world_box_god_simulator.md , Ages of Conflict https://vaporlens.app/app/2186320/ages_of_conflict_world_war_simulator , Songs of Syx https://vaporlens.app/app/1162750/songs_of_syx.md

**WorldBox suggestion boards**
- https://ideabox.featureupvote.com/ (top list), https://ideabox.featureupvote.com/?tag=UI , https://ideabox.featureupvote.com/?tag=AI
- https://ideabox.featureupvote.com/suggestions/255235/war-statistics
- https://ideabox.featureupvote.com/suggestions/256018/comment/375227
- https://ideabox.featureupvote.com/suggestions/626977/comment/698888
- https://bugbox.featureupvote.com/suggestions/625953/comment/697924
- https://bugbox.featureupvote.com/suggestions/370439/plans-and-plots-diplomacy-as-a-whole-never-happen-bug
- https://res.cloudinary.com/featureupvote/raw/upload/v1781353502/Worldbox_Statecraft_Update_Proposal_raljye.txt

**Steam discussions**
- https://steamcommunity.com/app/1206560/discussions/0/3195866557253701634
- https://steamcommunity.com/app/1206560/discussions/0/3418808914570182207
- https://steamcommunity.com/app/975370/discussions/0/7529517132612540047
- https://steamcommunity.com/app/975370/discussions/0/3716062978744447187
- https://steamcommunity.com/app/294100/discussions/0/3374907062168342428
- https://steamcommunity.com/app/281990/discussions/0/1318836262664624739
- https://steamcommunity.com/app/281990/discussions/0/1694922980051049335/

**itch.io**
- https://jokupelle.itch.io/ages-of-conflict/comments?before=6 , https://jokupelle.itch.io/ages-of-conflict/comments?after=845 , https://itch.io/post/6523178
- https://drtardigrade.itch.io/worldhistorysim
- https://bucephalus.itch.io/cultgame/devlog/773973/procedurally-generated-world-history-in-cultgame

**Design writing and press**
- https://www.designer-notes.com/old-world-designer-notes-7-characters/ , https://www.designer-notes.com/?p=1733
- https://acoup.blog/2021/05/07/collections-teaching-paradox-europa-universalis-iv-part-ii-red-queens/
- https://acoup.blog/2022/10/07/collections-teaching-paradox-crusader-kings-iii-part-iii-constructivisting-a-kingdom/
- https://axiomsofdominion.substack.com/p/snowballing-map-painting-blobbing
- https://scanlines.substack.com/p/my-first-125-hours-of-europa-universalis
- https://tobolds.blogspot.com/2025/11/history-in-eu5.html
- https://forums.penny-arcade.com/discussion/184778/crusader-kings-2-charlemagne-vs-carloman-fratricide-2-0/p3
- https://www.pcgamer.com/au/why-i-love-fallen-empires-in-stellaris
- https://www.pcgamesn.com/europa-universalis-5/dev-diary-pops
- https://www.pcgamesn.com/civilization-vi/mod-endgame-replay
- https://www.pcgamer.com/games/strategy/civilization-7s-game-changing-update-was-personally-challenging-for-its-creative-director-as-being-able-to-play-as-a-single-civ-wasnt-part-of-the-original-vision/
- https://www.pcgamer.com/super-worldbox-impressions
- https://www.pcgamer.com/randomly-generate-all-of-human-history-in-this-crusader-kings-2-mod-inspired-by-dwarf-fortress/
- https://www.pcgamer.com/games/strategy/the-challenges-of-developing-the-colony-sim-from-dungeon-keeper-to-dwarf-fortress-and-beyond/
- https://www.gamedeveloper.com/design/dwarf-fortress-and-rimworld-tell-very-different-stories
- https://gamedeveloper.com/design/rimworld-dwarf-fortress-and-procedurally-generated-story-telling
- https://rimworldwiki.com/wiki/AI_Storytellers
- https://lilys.ai/notes/1141351 (transcript notes of Tynan Sylvester's GDC talk)
- https://dwarffortresswiki.org/legends , https://dwarffortresswiki.org/index.php/Ages , https://dwarffortresswiki.org/Utility:Legends_viewer , https://www.dwarffortresswiki.org/index.php/World
- https://newreleases.io/project/github/Kromtec/LegendsViewer-Next/release/v1.1.0
- https://pcgworkshop.com/archive/grinblat2017subverting.pdf
- https://mkremins.github.io/blog/history-generation-epitaph
- https://hackaday.com/2025/06/25/simulating-empires-with-procedurally-generated-history
- https://www.startuphub.ai/ai-news/reviews/2026/pax-historia-review-ai-grand-strategy-game.md
- https://www.Github.com/yairm210/Unciv

---

## Part 11. Research library: repos, papers and data

Nobody has open-sourced a full "tribes to space age" history simulator, so the project fills a real gap. The pieces exist, though: a proven map pipeline (Red Blob, O'Leary), proven culture and state spreading (Azgaar), a real empire-formation model tested against history (Turchin), and one close cousin to study, Worlds: History Simulator.

Each table gives the license, language and how active it is, plus what to borrow. Sections 7 and 8 are the short version: what to read first, and what you can legally copy.

### 1. History and civilization simulators

The closest match to your idea is Worlds: History Simulator, a free, MIT-licensed Unity project that already does "humanity spreads from one spot, cultures and languages diverge, polities form". Nobody has shipped your full arc (tribes to space age) as open source, so the gap you want to fill is real.

Alive = last push to the repo as of December 2026. Stars are GitHub stars.

| Project | License | Language | Alive | What to borrow |
|---|---|---|---|---|
| [Worlds: History Simulator](https://github.com/Zematus/Worlds) ([itch page](https://drtardigrade.itch.io/worldhistorysim)) | MIT | C# (Unity) | Repo pushed Oct 2025; itch page says "On hold" since Oct 2022. 72 stars | The single best reference. Population spreads from one origin, cultures diverge from environment and contact, polities and languages emerge, tech levels per group, moddable discoveries. Read its Modding Guide for the data model. |
| [Veloren](https://github.com/veloren/veloren) (world sim notes in [devblog 61](https://veloren.net/devblog-61)) | GPL-3.0 | Rust | Very active, 7.8k stars | Staged world gen: terrain and ecology, then Antiquity (found civs, basic trade), then History (characters, wars, diplomacy), then live sim. Same language as your core. Study, don't copy (GPL). |
| [genworldvoronoi](https://github.com/Flokey82/genworldvoronoi) | Apache-2.0 | Go | Pushed Dec 2026, 24 stars | Port of Red Blob's planet generator plus cultures (river, nomadic, highland types), folk and organized religions, tribes that split and settle, city types, an event log and tick-based history. Closest code to your pipeline you can legally borrow ideas and code from. |
| [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) | MIT ([license file](https://raw.githubusercontent.com/Azgaar/Fantasy-Map-Generator/master/LICENSE)) | JS moving to TypeScript | Very active, 6.3k stars | Static snapshot, not a time sim, but its culture, religion and state expansion and its name bases are the best-tested in the hobby. Details in section 3. |
| [map-generator (khalidibnwalid)](https://github.com/khalidibnwalid/map-generator) | No license file | TypeScript, Vite, WebGL2 | Pushed Nov 2026, 19 stars | Your exact stack. Year-by-year sim where nations settle, fight over frontiers and break apart; terrain and forts slow invaders; scrubbable timeline and chronicle. Read it, but you can't reuse code without a license. |
| [WorldSim (RyanBabij)](https://github.com/RyanBabij/WorldSim) | Public domain (author says may change) | C++ | Last push May 2024, pre-alpha | Tribes of three races claim land and fight, with family trees. Useful mainly as a warning: the world gen got done, the civilization layer didn't. |
| [Unciv](https://github.com/yairm210/Unciv) | MPL-2.0 | Kotlin | Very active, 11.7k stars | Civ V rules (ancient to space race), AI city founding and diplomacy, built for modding with a modder guide. Good model for keeping tech trees and eras as data files instead of code. |
| [Freeciv](https://github.com/freeciv/freeciv) | GPL-2.0 | C | Very active, 1.6k stars | 30 years of AI for expansion, war and diplomacy, plus civil war splitting. Study the AI ideas only. |
| [OpenHistoria](https://github.com/OpenHistoria/OpenHistoria) | AGPL-3.0 | TypeScript | Pushed Jun 2026, 11 stars | Open alternative to Pax Historia. Shows how others pair a map with an AI narrator. AGPL is the strictest license here. |
| [Turing Institute GUARD](https://github.com/alan-turing-institute/guard/releases/tag/v0.15) | MIT | Python | Archived Mar 2025 (Python notebooks), 12 stars | A working re-implementation of Turchin's empire-formation model (section 5). The cleanest "realistic state formation" code to read. |

Closed games worth studying for design, not code: Dwarf Fortress (legends mode), WorldBox, Ages of Conflict, Crusader Kings 3, Caves of Qud (history generator, section 5). Pax Historia shows what an AI narrator on top of a sim can add.

Many tiny 2026 repos match "civilization simulator" (most under 5 stars, often AI-generated, no history to judge). I skipped them except where noted.

### 2. Map, terrain, climate and rivers

Red Blob Games (Amit Patel) and Martin O'Leary are the two sources nearly every Voronoi map generator descends from, Azgaar's included. Their code is Apache-2.0 and MIT, so you can port it to Rust freely.

| Resource | License | Language | Alive | What to borrow |
|---|---|---|---|---|
| [mapgen4](https://www.redblobgames.com/maps/mapgen4/) ([code](https://github.com/redblobgames/mapgen4)) | Apache-2.0 | TypeScript | Pushed Dec 2026, 989 stars | Delaunay and Voronoi via delaunator, wind and rainfall simulation that decides biomes and rivers, rivers as binary trees, oblique "hand-drawn atlas" rendering in WebGL2. The best match for your living-atlas look. |
| [Red Blob planet generation](https://www.redblobgames.com/x/1843-planet-generation) ([code](https://github.com/redblobgames/1843-planet-generation)) | Apache-2.0 | JavaScript | Pushed Dec 2026, 169 stars | Voronoi on a sphere, plates flood-filled from random seeds, mountains and trenches from converging or diverging plates. The author says it's a one-week experiment and the plate part is buggy. Use it if you ever want a globe. |
| [Martin O'Leary: Generating fantasy maps](https://mewo2.com/notes/terrain/) ([code](https://github.com/mewo2/terrain)) | MIT (README) | JavaScript (D3) | Finished in 2016, 3k stars | Lloyd-relaxed points, depression filling (Planchon-Darboux), erosion by slope and square root of water flow, city placement by score, region borders grown by movement cost over slope and rivers. Short, clear, easy to port. |
| [WorldEngine](https://github.com/Mindwerks/worldengine) | MIT | Python | Pushed Nov 2026, 1.1k stars | Plate tectonics, erosion, rain shadow, temperature, permeability, Holdridge life-zone biomes. Good checklist of which physical layers matter. |
| [plate-tectonics (platec fork)](https://github.com/Mindwerks/plate-tectonics) | LGPL-3.0 | C++ | Pushed Nov 2025, 98 stars | The plate engine WorldEngine uses. Heavy for a browser; read for ideas. |
| [Undiscovered Worlds](https://github.com/JonathanCRH/Undiscovered_Worlds) | GPL-3.0 | C++ | Last push Sep 2024, 107 stars | Whole-planet generator with realistic climate and coastlines. Study only (GPL). |
| [tectonics.js](https://github.com/davidson16807/tectonics.js) | CC-BY-4.0 | JavaScript | Last push Aug 2020, 234 stars | Full plate tectonics over geological time in the browser. Shows how far you can push it; overkill for a history sim. |
| [bevy-hydrology](https://github.com/evroon/bevy-hydrology) | MIT | Rust | Pushed Dec 2026, 14 stars | Particle-based hydraulic erosion in Rust. Port the erosion step if O'Leary's version looks too smooth. |
| [SimpleErosion](https://github.com/weigert/SimpleErosion) | No license | C++ | Last push 2020, 135 stars | The well-known particle erosion write-up. Read only; no license. |

What to take for your build: O'Leary's pipeline (shapes, then erosion, then rivers, then cost-based borders) on mapgen4's mesh and wind model. Plates are optional; a 2D world with a shaped heightmap is enough for history.

### 3. Cultures, languages, names and religions

For distinct-feeling peoples, the proven recipe is: a small generated phonology per culture, words built from it, and sound changes applied when a culture splits so daughter languages still look related. Azgaar shows how to make culture, religion and state borders interact on the map.

| Resource | License | Language | Alive | What to borrow |
|---|---|---|---|---|
| [Azgaar FMG culture, religion and state systems](https://deepwiki.com/Azgaar/Fantasy-Map-Generator/3-cultural-and-political-systems) (third-party code walkthrough) | MIT (the code) | JS/TS | Active | Cultures flood-fill outward weighted by terrain cost; states grow from capitals with a priority queue that is cheaper across same-culture cells, so borders follow cultures; religions spread with terrain and borders as soft barriers. Name bases are syllable Markov chains trained on real place names, with length bounds and per-culture suffixes. |
| [gen](https://www.zompist.com/genhelp.html) and [SCA²](https://www.zompist.com/sca2.html) (Mark Rosenfelder, zompist.com) | No license stated | JavaScript (web tools) | Stable, unchanged for years | gen: sound categories plus syllable patterns, with a power-law "dropoff" so earlier sounds are more common (feels natural). SCA²: rules like `target/replacement/environment` to evolve words. Reimplement the ideas in Rust; both are small. |
| [Lexurgy](https://github.com/def-gthill/lexurgy) | GPL-3.0 | Kotlin | Pushed Dec 2026, 72 stars | Serious sound change applier with feature matrices and syllables. Study its rule language if you want realistic language families. |
| [Brassica](https://github.com/bradrn/brassica) | No standard license detected | Haskell | Pushed Dec 2026, 46 stars | Another full sound change applier. Same use as Lexurgy. |
| [monke](https://github.com/terahlunah/monke) | No license | TypeScript | Pushed Oct 2026, 30 stars | Grammar-based word generator for conlangers. Read only. |
| [fantasygen](https://github.com/alxgiraud/fantasygen) | ISC (MIT-like) | JavaScript | Last push Jul 2023, 48 stars | Small Markov-chain name generator you can port directly. |
| [genling](https://github.com/2sh/genling-py) | GPL-3.0 | Python | Last push Mar 2023 | Word generator library with weighted phonotactics. Study only. |
| Gleb ([forum thread](https://verduria.org/viewtopic.php?p=491)) | Unknown | Web tool | Version 0.3.1a seen in posts | Generates a whole random phonology (consonants, vowels, syllable shape, allophony) from a seed. The thread shows many sample outputs; good for seeing how varied a believable inventory is. |
| [WALS: World Atlas of Language Structures](https://github.com/cldf-datasets/wals) | CC-BY-4.0 | Data (CLDF) | Updated Sep 2026 | Real frequencies of language features (word order, number of vowels, tones). Use it to weight your random phonologies and grammars so they look like plausible human languages. |
| [Axelrod, "The Dissemination of Culture" (1997)](https://econpapers.repec.org/RePEc:sae:jocore:v:41:y:1997:i:2:p:203-226) | Paper | n/a | Classic | Neighbours copy traits more often the more alike they already are. Local convergence produces stable cultural regions with sharp edges. A cheap rule for culture drift between your Voronoi cells. |
| [Jansson, "Modelling cultural evolution" (2026 preprint)](https://arxiv.org/pdf/2601.00433) | arXiv preprint | n/a | Current | Survey of the model families: random copying as baseline, conformity bias, threshold cascades, SIR-style spread of ideas, networks. A menu for how religions and ideologies spread. |
| [Mark R. Johnson on Ultima Ratio Regum (2015)](https://www.cs.kent.ac.uk/events/2015/AISB2015/proceedings/aiAndGames/AI-games-15_submission_01--MarkJohnson-modelling.pdf) | Paper | n/a | Game still in development | About 40 generated civilizations and a religion generator (gods, festivals, eschatology, attitudes to other faiths). Lesson: culture should drive behaviour, not sit as lore; only a few hundred key actors are fully simulated at once. |

What to take for your build: Azgaar's spreading rules for the first map, gen-style phonologies weighted by WALS, SCA-style sound changes when a culture splits, and Axelrod-style similarity copying for drift over time.

### 4. Rust and WebAssembly building blocks

Every crate below is MIT, Apache-2.0 or ISC, so all are safe to ship. The one real trap is randomness: Rust's `StdRng` and `SmallRng` are declared non-portable, so a seed can give a different world after a library update. Use a named generator such as ChaCha8 or PCG.

Versions and dates are from crates.io's API on 16 Dec 2026.

| Crate | License | Latest | Use it for |
|---|---|---|---|
| [delaunator](https://docs.rs/crate/delaunator/latest) | ISC | 1.1.0, May 2026 | Delaunay triangulation; 10,000 points in about 3.8 ms on a 2017 laptop. The same algorithm mapgen4 uses, so Red Blob's dual-mesh code ports over directly. |
| [voronoice](https://github.com/andreesteve/voronoice) | MIT | 0.2.0, 2022 | Voronoi cells with Lloyd relaxation built in. Quiet since 2023, but small and done. |
| [spade](https://github.com/Stoeoef/spade) | MIT or Apache-2.0 | 2.15.1, Mar 2026 | Robust Delaunay with constraints, if you need fixed coastlines or borders as edges. |
| [noise](https://github.com/Razaekel/noise-rs) | MIT or Apache-2.0 | 0.9.0, Mar 2024 | Perlin, simplex and fractal noise for heightmaps. |
| [fastnoise-lite](https://github.com/Auburn/FastNoiseLite) | MIT | 1.1.1, Mar 2024 | Same author's noise library across Rust, GLSL and JS, so the sim (Rust) and a shader (GPU) can share identical noise. |
| [hecs](https://docs.rs/crate/hecs/latest) | MIT or Apache-2.0 | 0.11.4, Dec 2026 | Minimal ECS: a library, not a framework, no scheduler. Fits a single-threaded tick loop in a Web Worker. |
| [bevy_ecs](https://github.com/bevyengine/bevy) | MIT or Apache-2.0 | 0.20.1, Oct 2026 | Fuller ECS with systems and schedules, usable without the rest of Bevy. Heavier; pick it only if you want its scheduler. |
| [rand_chacha](https://github.com/rust-random/rand) / rand_pcg / rand_xoshiro | MIT or Apache-2.0 | 0.10.x, Nov 2026 | Portable, seedable generators. Give each subsystem its own stream (climate, culture, war) so adding a feature doesn't reshuffle every other result. |
| [petgraph](https://github.com/petgraph/petgraph) | MIT or Apache-2.0 | 0.8.3, Sep 2025 | Graphs for trade routes, diplomacy, language family trees. |
| [rstar](https://github.com/georust/rstar) | MIT or Apache-2.0 | 0.14.0, Nov 2026 | Spatial index for "nearest city" and "cells within range" queries. |
| [wasm-bindgen](https://github.com/wasm-bindgen/wasm-bindgen) and [serde-wasm-bindgen](https://github.com/RReverser/serde-wasm-bindgen) | MIT or Apache-2.0 | 0.2.130 / 0.6.5 | The Rust-to-JS bridge. Send compact typed arrays to the renderer each tick; send rich objects only for UI panels. |
| [wasm-bindgen-rayon](https://docs.rs/crate/wasm-bindgen-rayon/latest) | Apache-2.0 | Current | Multi-threaded Rust in the browser. Needs nightly Rust, SharedArrayBuffer and cross-origin isolation headers. Skip it at first; one worker is enough. |

Determinism notes, from the [Rand book](https://rust-random.github.io/book/crate-reprod.html) and the [WebAssembly nondeterminism list](https://www.webassembly.org/docs/nondeterminism/):

- Ordinary float maths in Wasm is deterministic; only NaN bit patterns and some SIMD edge cases vary. Never let a NaN reach saved state.
- Floating-point distributions in `rand_distr` may differ across platforms because of `sin`, `exp` and friends; the Rand book recommends `libm`.
- Never sample `usize` directly; Wasm is 32-bit and your PC is 64-bit.
- Threads make results order-dependent. Keep the sim single-threaded or make each parallel step order-independent.

### 5. Research on simulating history realistically

Two schools exist, and your sim needs both. Simulation (Turchin, Dwarf Fortress) makes the map behave believably; generation after the fact (Caves of Qud) makes the chronicle read like history. Turchin's model is the strongest evidence that a simple grid sim can reproduce real empire patterns.

| Source | Type | What to borrow |
|---|---|---|
| [Turchin et al. 2013, "War, space, and the evolution of Old World complex societies"](https://pmc.ncbi.nlm.nih.gov/articles/PMC3799307) (PNAS, open access) | Agent-based model | 100 km cells; each carries "ultrasocial" traits (costly institutions) and military-tech traits that spread outward from the steppe edge. Polities grow by conquering neighbours and break up more often when big and low in ultrasociality. It explains 65% of where real empires appeared, 1500 BCE to 1500 CE; without the steppe military-tech effect, that drops to 16%. The core loop of your conquest system, already tested against history. |
| [Madge et al. 2019, "Assessing Simulations of Imperial Dynamics"](https://arxiv.org/pdf/1903.11729) with [code (GUARD)](https://github.com/alan-turing-institute/guard/releases/tag/v0.15) | Replication, MIT code | Re-implements Turchin's model and confirms it. Warns that it does not reproduce real polity sizes or shapes (too many small states), and that "attack the weakest neighbour" AI fits history worse than random attacks. |
| [Structural-demographic theory (Turchin's overview)](https://peterturchin.com/research/structural-demographic-theory) and [Wikipedia summary](https://en.wikipedia.org/wiki/Structural-demographic_theory) | Theory | Four parts: population, elites, state, instability. Population growth past available jobs lowers wages; too many elites chasing too few positions ("elite overproduction") drives infighting; a broke state loses legitimacy. Gives you internal rise-and-fall without scripting it. |
| [Turchin and Nefedov, *Secular Cycles*](https://press.princeton.edu/node/52401) (Princeton, 2009) | Book | Century-long population growth, then stagnation, decline, state failure and territorial loss, tracked with prices, wages, elite numbers and state finances in England, France, Russia and Rome. Use it to sanity-check that your empires cycle on believable timescales. |
| [Grinblat and Bucklew 2017, "Subverting Historical Cause & Effect"](https://pcgworkshop.com/archive/grinblat2017subverting.pdf) and the [GDC 2018 talk](https://gamedeveloper.com/design/video-procedurally-generating-history-in-i-caves-of-qud-i-) | Paper + talk (Caves of Qud) | Pick events, then invent the causes after the fact; shared state makes later events reuse earlier traits so players read causation into them. Text comes from Tracery-style replacement grammars keyed to state. Use this for your chronicle text and for flavour on top of the real sim. |
| [Dwarf Fortress world generation (wiki)](https://www.dwarffortresswiki.org/index.php/World) | Wiki | Pipeline: elevation, rainfall, temperature, drainage, volcanism fields; then erosion and rivers; rain shadows; biome checks that reject bad worlds; then place civilizations and run history as a zero-player strategy sim that writes an event log. The "reject and regenerate" step is worth copying. |
| ["Practices in Procedural Generation"](https://gdcvault.com/play/1023372/contactUs) (Tarn Adams and Tanya Short, GDC 2016) | Talk | Dwarf Fortress author on practical procedural generation, with live editing of game systems. I confirmed the session page only, not the video. |
| [Veloren devblog 61](https://veloren.net/devblog-61) | Dev blog | Staged history: terrain, then antiquity, then history (characters, wars), then live play. Plus a planned supply-and-demand economy where prices react to sieges. |

What to take for your build: Turchin's conquest and diffusion loop for the map; SDT variables (population pressure, elite count, treasury, legitimacy) inside each polity for collapse; Qud-style grammar for the chronicle.

### 6. Real-world data for tuning tech, population and cultures

Use these to calibrate, not to copy: "how fast did population grow after farming", "how long did empires last", "how many vowels does a typical language have". Your sim stays fictional; the numbers keep it believable. Watch the NC (non-commercial) licenses if you ever sell the game.

| Dataset | License | Covers | Use it for |
|---|---|---|---|
| [Cliopatria (Seshat)](https://github.com/Seshat-Global-History-Databank/cliopatria) | See its LICENSE.md (not stated on the page) | 1,600+ polities, about 14,000 records, 3400 BCE to 2024 CE, as one GeoJSON with borders by year | Real distributions of empire lifespans, sizes and how often borders change. The best single file for calibrating rise and fall. |
| [Seshat Databank downloads](https://seshat-db.com/downloads_page) (Equinox-2020 and others) | CC BY-NC-SA for replication sets | Social complexity, warfare tech, religion, agriculture for many past polities, Neolithic to Industrial Revolution | Which institutions and techs appear together and in what order. Ideal for building a tech and institution tree grounded in real sequences. |
| [HYDE 3.2](https://essd.copernicus.org/articles/9/927/2017/) (also via [Our World in Data](https://ourworldindata.org/grapher/cropland-use-over-the-long-term?time=-10000..-1000)) | CC BY (article); OWID data CC BY 4.0 | Population, urban share, cropland and pasture, 10,000 BCE to 2015 | Population growth curves per era, and how much land farming takes. |
| [Maddison Project Database 2023](https://www.rug.nl/ggdc/historicaldevelopment/maddison/releases/maddison-project-database-2023?lang=en) | CC BY 4.0 | GDP per head and population, 169 countries, long run to 2022 | Pre-industrial income levels, and how sharply industrialization lifts them. Calibrates your industrial age. |
| [D-PLACE](https://d-place.org/) | CC BY-NC 4.0 | Cultural practices of real societies linked to language and environment | Which cultural traits go with which environments (for example, herding in dry grasslands). Lets climate shape culture believably. |
| [WALS](https://github.com/cldf-datasets/wals) | CC BY 4.0 | Grammar and sound features of world languages | Weights for your language generator (section 3). |
| [Database of Religious History](https://www.arts.ubc.ca/news/bringing-big-data-to-religious-history/)  | Not stated | Expert answers on beliefs and practices of past religions | Realistic combinations of beliefs for your religion generator. I didn't check its access terms. |
| [Timeline of historic inventions (Wikipedia)](https://en.wikipedia.org/wiki/Timeline_of_historic_inventions) | Wikipedia text is usually CC BY-SA (check footer) | Dated inventions from stone tools to the present | A first-pass ordering of your tech tree from tribes to space age. |

### 7. Top 10 to study first

In this order, because each one feeds a build step in the plan.

1. **[Worlds: History Simulator](https://github.com/Zematus/Worlds)** (MIT). Play it, then read its Modding Guide for how it models groups, cultures and discoveries. It is your nearest neighbour.
2. **[Martin O'Leary's terrain notes](https://mewo2.com/notes/terrain/)** (MIT). The whole map pipeline in one readable page; port it to Rust first.
3. **[mapgen4](https://www.redblobgames.com/maps/mapgen4/)** (Apache-2.0). Wind, rain, rivers and the hand-drawn atlas look you want.
4. **[Turchin et al. 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3799307)** with the [GUARD replication](https://github.com/alan-turing-institute/guard/releases/tag/v0.15) (MIT). A conquest and diffusion loop proven against real history.
5. **[Azgaar's culture, state and religion systems](https://deepwiki.com/Azgaar/Fantasy-Map-Generator/3-cultural-and-political-systems)** (MIT). Cost-weighted spreading and Markov name bases for the opening map.
6. **[genworldvoronoi](https://github.com/Flokey82/genworldvoronoi)** (Apache-2.0). A working pipeline from terrain to cultures, religions, tribes and event log you can borrow from legally.
7. **[Caves of Qud history paper](https://pcgworkshop.com/archive/grinblat2017subverting.pdf)** and [GDC 2018 talk](https://gamedeveloper.com/design/video-procedurally-generating-history-in-i-caves-of-qud-i-). How to turn raw sim events into a chronicle worth reading.
8. **[zompist gen](https://www.zompist.com/genhelp.html) and [SCA²](https://www.zompist.com/sca2.html)**. Phonologies and sound change, the core of believable language families. Reimplement, don't copy.
9. **[Structural-demographic theory](https://peterturchin.com/research/structural-demographic-theory)**. The internal-pressure variables that make empires decay without scripting.
10. **[Cliopatria](https://github.com/Seshat-Global-History-Databank/cliopatria)**. Real empire lifespans and sizes to tune your sim against.

### 8. Licensing: what you can actually reuse

Short version: copy code only from MIT, Apache-2.0, ISC or BSD projects; read GPL projects for ideas and write your own. I'm not a lawyer, so treat this as a practical guide, not legal advice.

| License | Seen in | Can you copy code into your game? |
|---|---|---|
| MIT, ISC, BSD | Worlds, Azgaar FMG, O'Leary terrain, WorldEngine, fantasygen, GUARD, most Rust crates | Yes, for any purpose, even commercial. Keep the copyright and license text in your repo. A TypeScript-to-Rust port still counts as a copy, so keep the notice. |
| Apache-2.0 | mapgen4, Red Blob planet gen, genworldvoronoi, many Rust crates | Yes, like MIT, plus an explicit patent grant. Keep the license and any NOTICE file, and mark files you changed. |
| MPL-2.0 | Unciv | Per file: if you copy and change an MPL file, that file stays open; the rest of your game can use any license. |
| LGPL-3.0 | plate-tectonics | Meant for linking as a separate library. Awkward with a single compiled Wasm file; avoid copying it. |
| GPL-2.0 / GPL-3.0 | Veloren, Freeciv, Lexurgy, Undiscovered Worlds, genling | Only if your whole game becomes GPL and you publish its source. Ideas and algorithms aren't covered, so reading and re-implementing in your own words is the normal route; translating their code line by line is not. |
| AGPL-3.0 | OpenHistoria | Like GPL, and it also applies when the game runs on a server. Avoid copying. |
| CC BY 4.0 (on code) | tectonics.js | Allowed with credit, though CC licenses aren't written for software. Fine for small borrowings. |
| No license | khalidibnwalid map-generator, monke, SimpleErosion, zompist tools | All rights reserved by default. Read and learn; don't copy. |
| CC BY-NC (data) | Seshat replication sets, D-PLACE | Fine for tuning numbers while the game is a hobby. Don't ship the data itself in anything you sell; deriving your own rough parameters from it is a grey area, so keep notes on what you used. |

If you might sell the game later, keep a simple file listing every borrowed piece, its source and its license from day one.

### 9. What I couldn't verify

- **GitHub pages hit a rate limit partway through.** For these I read GitHub's own API record (license, stars, last push, description) but not the README: Veloren, Freeciv, OpenHistoria, Lexurgy, Brassica, monke, fantasygen, genling, the WALS dataset, plate-tectonics, Undiscovered Worlds, tectonics.js, bevy-hydrology, SimpleErosion, voronoice, spade, noise-rs, FastNoiseLite and Bevy. Crate versions and licenses came from crates.io's API.
- **Amit Patel's original "Polygonal map generation" article** (Stanford site) would not load. The mapgen4 page links to it and covers the same ideas.
- **Gleb:** I found forum posts with its output, but no official page, author or license.
- **Licenses not stated on the page:** Cliopatria (has a LICENSE.md I couldn't open), Database of Religious History (access terms unknown), zompist tools (no license given), Brassica (GitHub couldn't classify it).
- **Azgaar mechanics** come from a third-party code walkthrough (DeepWiki), not Azgaar's own docs. Verify in the source before porting.
- **Worlds activity:** the repo was pushed in Oct 2025, but its itch.io page says "On hold" since Oct 2022. Treat it as dormant.
- **Turchin 2013:** the paper itself doesn't publish code; GUARD is the Turing Institute's re-implementation, archived in 2025.
- **Talks:** I read the session pages and summaries for the GDC 2016 (Tarn Adams) and GDC 2018 (Caves of Qud) talks, not the videos.
- **Not researched:** closed games (WorldBox, Ages of Conflict, Songs of Syx, Crusader Kings 3) beyond naming them; they publish no code or design data I could check.

### Sources

Every link above is a page I opened on 16 December 2026, except the GitHub repos listed in the first bullet, which I checked through GitHub's API.

---

## Part 12. Open questions and what couldn't be verified

### Open questions

- **Map size:** one continent, or several islands from the start?
- **Names:** generated names per culture, or one naming style to start?
- **Scale:** how many civilizations at once before it slows down?
- **Pacing:** decided 19 Dec 2026: era-based ticks, CK3-like detail from the classical age, long but finishable runs. Still open: the exact tick length per era.
- **Sprites first:** placeholder blocks until M3, or a sprite sheet before then?
- **Tick lengths per era:** set once the headless runner (1226) can measure tick cost at each age.
- **Calendar:** count up from year 1 (the review) or count down to a year zero the world picks (idea 0010)?
- **Camera-based detail (row 1196):** drop it or base detail on importance.

### What couldn't be verified for the feature list (19 Dec 2026)

- reddit.com is blocked for this browser, so no Reddit wishlists are used, and I did not go round the block through mirrors.
- Pages marked "stored copy" by the fetch tool (Songs of Syx wiki, DF World activities, Worlds itch page, several GitHub READMEs) may lag the live pages.
- Rows tagged genre: name a game whose mechanic I know but did not re-check today.
- I did not read the "World sim: what to improve next" doc itself, only its working notes, so Part 1's improvements-review rows come from those notes.
- CK3 speed figures come from one dev diary's test runs on the developer's hardware; your PC and the Rust core will differ.
- docs/contracts.md, docs/build-plan.md and docs/art-direction.md aren't in the project folder. If they exist on your PC, they still need the era-based tick and full-build changes.

---

## Part 13. Related files

- **CLAUDE.md:** short rulebook coding agents read automatically. Points here and repeats the hard rules.
- **VISION.md, CIV_IDEAS.md, FEATURES.md:** merged into this file; kept for now.
- **Review doc "World sim: what to improve next":** https://claude.ai/artifact/VoTaCcwAjDnetHr4tdLY4t (merged into Part 9)
- **Research library doc:** https://claude.ai/artifact/Lu19ybkWsrF97khKqpAScd (merged into Part 11)
- **Ideas doc:** https://claude.ai/artifact/U7Bdy3qq2Mv3kqVRrJL7Tb (older; replaced by VISION.md and now this file)
- **Build plan doc:** https://claude.ai/artifact/JzC38vzT3LZVhcofq1wnmR (older; its art section is the old vector style)
- **Figma mockup:** https://www.figma.com/design/ItkxTHhyzftgGPKrG9VsPc
