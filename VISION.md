# World history sim: the full vision

One file with everything decided so far: the vision, every idea, the build plan, art direction, UI, agent rules, and the research library with all repos and sources. Hand this to the orchestrator (Opus) as the master reference. CLAUDE.md stays the short rulebook; this is the long version.

Compiled 2026-12-16.

---

## Part 1. The vision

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

Each age adds at least one new thing you can see on the map. Version 1 covers ages 1 to 3 only.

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

## Part 2. Every feature idea

### Must have (version 1)

Without these it isn't the game.

- **Generated map:** continents, rivers, mountains, coasts and climate bands from a world code.
- **Tribes to kingdoms:** groups spawn, settle, grow, spread and split.
- **Scarcity:** famine, drought and running out of land push migration and war.
- **Overreach:** big empires get hard to run and break apart.
- **Uneven start:** regions with good crops and animals get farming first.
- **Map shape matters:** ideas spread easily within a climate band and slowly across deserts, jungles and mountains.
- **History log:** every big event is written down with its year.
- **Speed control:** pause, slow down, skip ahead centuries.
- **Ages you can see:** each age adds one new thing on screen. Tribal, ancient and medieval only.
- **World codes:** the same code always gives the same history.
- **Less detail far away:** regions you aren't looking at run in a simpler way, so it stays smooth.

### Later: more ages

- **Age of sail:** ships cross oceans, new continents get found and colonized.
- **Industrial:** railways, fast-growing cities, smoke.
- **Modern:** world wars, alliances, nuclear scars, city lights at night.
- **Information age:** ideas and revolutions spread almost instantly.
- **Space age:** satellites, moon base, Mars colony, colony ships.

### Later: why civilizations differ

- **Isolation:** cut-off regions fall behind or develop their own way.
- **Contact shock:** disease and conquest when an advanced civ meets an isolated one.
- **Resources:** coal, iron and oil decide who industrializes.
- **Catching up:** trading with leaders speeds up copying technology.
- **Different tech paths:** ships for one, gunpowder for another.

### Later: politics and diplomacy

- **Government types:** chiefdom, monarchy, republic, empire, democracy or dictatorship, each with its own way to collapse.
- **Revolutions:** inequality or famine topples rulers and changes the flag.
- **Colonies and independence:** colonies break away centuries later.
- **Royal marriages:** deaths can merge kingdoms or start succession wars.
- **Treaties and betrayal:** broken promises are remembered for centuries.
- **Alliances and unions:** small states team up against a giant.

### Later: culture and story

- **Culture drift:** languages, religions and flags change as civilizations split.
- **Religions:** faiths spread, split into sects and start holy wars.
- **Languages:** old city names linger on later maps.
- **Great people:** conquerors, prophets and inventors who change history.
- **Golden ages:** rich, peaceful eras produce art, wonders and thinkers.
- **One-sided histories:** each civilization writes its own version of events.
- **Myths that change:** real events become legends retold differently.
- **Dark ages:** knowledge is lost after a collapse and found again later.
- **Ruins:** fallen cities leave ruins, relics and roads that later civilizations reuse.
- **Archaeology:** late civilizations dig up empires you watched fall.

### Later: world and economy

- **Climate eras:** ice ages and warm periods move where people can live.
- **Disasters:** volcanoes, tsunamis, droughts and plagues.
- **Trade routes:** caravans and ships link cities, and broken routes hurt regions.
- **Money and trade:** coins, banks, and crashes that spread.
- **Huge building projects:** canals, walls and dams that stay on the map.
- **Migrations:** large groups move after wars or famines and mix cultures.
- **Pollution:** industry warms the climate toward a modern crisis.
- **Military eras:** spears to drones, so wars look different each age.

### Later: watching tools

- **Follow camera:** lock onto one city or family.
- **Timeline scrubber:** drag back through history and watch borders change.
- **Event alerts:** pause on big moments.
- **Stats graphs:** population, wars per century, gap between richest and poorest.
- **Zoom levels:** empires from far away, one city's streets up close.
- **Music by age:** drums early, orchestras later, synths in space.

### Cut for now

Good ideas, but each is close to its own game or needs the rest first.

- **Fantasy mode:** magic and other species. That's closer to Age of Myth.
- **What-if rewind:** change one past event and split history. Needs world codes and a solid save system first.
- **Globe view:** a spinning round planet. A flat map is far simpler.
- **Terraforming and colony rebellions:** only matters once the space age exists.
- **Superpowers and cold wars:** needs modern-age politics working first.
- **Wildlife:** taming and extinction add a lot of simulation for little on screen.
- **Optional nudges:** dropping in meteors or plagues. Turns watching back into playing.
- **Colony ship ending:** a new world starts where the last ship lands. Keep it as the long-term goal.

---

## Part 3. Build plan (version 1: tribal to medieval)

The plan the orchestrator (Opus) hands out to Sonnet subagents. It fixes the stack, structure, contracts and order of work.

### 1. Stack

- **Simulation core:** Rust, compiled to WebAssembly with wasm-bindgen and wasm-pack.
- **Front end:** TypeScript, built with Vite.
- **Rendering:** PixiJS (WebGL) for the map, plain HTML and CSS for panels and the history log.
- **Threading:** the WebAssembly core runs inside a Web Worker, so the map never freezes while the world updates.
- **Randomness:** one seeded generator (rand_chacha) owned by the core, with a separate stream per subsystem (climate, culture, war). No other randomness anywhere.
- **Tests:** cargo test for the core, Vitest for TypeScript, Playwright for screenshots and end-to-end runs.
- **Machine:** CachyOS PC, 16 GB RAM, hard disk. Use the mold linker and keep the core a small crate.

Not used in version 1: Bevy, any server, any network play.

### 2. Folder layout

```
world-sim/
  CLAUDE.md            rules every agent reads first
  VISION.md            this file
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

### 3. Contracts between parts

These stop subagents drifting. Any change goes through the orchestrator and is written into contracts.md first.

- **The core owns all state.** The browser only reads; it never changes the world.
- **One tick = one year.** Speed control only changes how many ticks run per second.
- **Map data crosses as typed arrays.** Terrain, owner and population per region are views into WebAssembly memory, with no copying each frame.
- **Events cross as a small list per tick.** Each event has a year, a type, the civs involved, the region, and a short text the core writes.
- **Ids never get reused.** A dead civ keeps its id forever, so the history log always points to the right one.
- **Same seed, same history.** Seed 42 for 500 years must give the exact same event list every time, on any machine.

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

### 5. How the agents work

- **Opus (orchestrator):** reads this file and contracts.md, splits each milestone into small jobs, reviews every change, keeps contracts current, runs the milestone checks.
- **Sonnet subagents:** each gets one job with the exact files it may touch, the contract it must follow, and the test that proves it's done.
- **One job, one area:** a subagent on rendering never edits core/, and the other way round.
- **Every job ends green:** cargo test, Vitest and the golden run pass before merge.
- **Git:** one branch per job, small commits, the orchestrator merges.
- **If a contract seems wrong:** stop and report it. Don't work around it.

### 6. Targets on the PC

- 200 to 500 map regions in version 1.
- 1,000 years of history in about 5 minutes at the fastest speed.
- Smooth map at 60 frames per second while the simulation runs.

### 7. Risks

- **Subagents drift:** contracts and the golden run catch it; the orchestrator rejects changes that break them.
- **Rust slows agents down:** keep core functions small and well tested so compile errors stay local.
- **Hard disk build times:** mold linker, one small crate, few dependencies.
- **Not fun to watch:** M4 is the real test. If watching isn't interesting by then, tune pressures before adding anything.
- **Scope creep:** anything from "Later" waits until M6 is done.
- **Wrong randomness:** Rust's StdRng and SmallRng aren't portable across versions. Use ChaCha only, never sample usize directly (Wasm is 32-bit), keep NaN out of saved state.

---

## Part 4. Art direction (pixel art)

Chosen style: pixel art. This replaces the earlier flat-vector "living atlas" idea for the map. The UI panels stay modern.

- **Map:** each map pixel gets a biome color, like a WorldBox-style world.
- **Scaling:** nearest-neighbor, whole-number zoom only (1x, 2x, 4x, 8x). Never smooth or blur pixels.
- **Palette:** one fixed palette in docs/art-direction.md. No new colors without updating that file.
- **Sprites:** 16x16 for settlements, 8x8 for small markers and units, drawn by agents as color-index grids in code (web/src/sprites/), palette only.
- **Settlements grow by age and size:** camp, village, town, walled town, castle.
- **Borders:** civ color as a tinted overlay on owned pixels plus a solid border.
- **Civ colors:** a fixed set of 12.
- **No AI-generated images.** Placeholder blocks are fine until a sprite exists.
- **Backup:** one CC0 pixel pack at most, so the style stays consistent. Pixel-art tools an agent could drive (for example an Aseprite MCP) are unverified; check before relying on one.

## Part 5. UI (Figma mockup)

File: "World Sim UI Mockup", https://www.figma.com/design/ItkxTHhyzftgGPKrG9VsPc (file key ItkxTHhyzftgGPKrG9VsPc).

- **Screens:** style sheet with color variables and CSS names, main map view, civ info panel (example civ "Vaelor"), history log.
- **Panels:** dark see-through panels over the map, brass accent color.
- **Type:** Instrument Sans for UI, EB Garamond for place names.
- **Territories:** civ colors at 30% tint.
- **Note:** the mockup map was drawn in the older vector style. Use it for panels, colors and type only; the map is reference.
- **Known fixes:** two top-bar age labels sit too close; one mountain label is partly hidden.

## Part 6. Open questions

- **Map size:** one continent, or several islands from the start?
- **Names:** generated names per culture, or one naming style for version 1?
- **Scale:** how many civilizations at once before it slows down?
- **Pacing:** how many real minutes should a full run from tribes to space take?
- **Sprites first:** placeholder blocks until M3, or a sprite sheet before then?

---

## Part 7. Research library: repos, papers and data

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

## Part 8. Related files

- **CLAUDE.md:** the short rulebook every agent reads first (stack, commands, 8 hard rules, pixel art rules, licensing). Kept beside this file.
- **Ideas doc:** https://claude.ai/artifact/U7Bdy3qq2Mv3kqVRrJL7Tb
- **Build plan doc:** https://claude.ai/artifact/JzC38vzT3LZVhcofq1wnmR (its art section is the old vector style; Part 4 here replaces it)
- **Research library doc:** https://claude.ai/artifact/Lu19ybkWsrF97khKqpAScd
- **Figma mockup:** https://www.figma.com/design/ItkxTHhyzftgGPKrG9VsPc
