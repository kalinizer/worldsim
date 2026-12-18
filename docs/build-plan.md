# Build plan

Status: **approved 2026-12-16**
Current milestone: none. **Version 2, all eight ages, finished 2026-12-17** (version 1, M0 to M6, finished 2026-12-16)

Version 1 is done when M6 is done. Work only on the current milestone. When it passes its "done when" list, the orchestrator updates the line above.

The numbers below are targets. Measured results are listed next to them. If a target turns out to be wrong, change it here on purpose rather than ignoring it.

## The simulation in short

- The map is 960 x 540 cells. Land is grouped into about 1,500 regions. Terrain is stored per cell, but population, ownership and war are simulated per region, which keeps a tick cheap.
- History starts in 3,000 BCE. One tick is one year. The sim has no fixed end, but version 1 is balanced for the 4,500 years up to about 1,500 CE.
- Every group is a civ with an id, from its first wandering band to an empire. Its stage changes: tribe, chiefdom, kingdom, empire. Tribes have no color and own no land.
- Each civ has its own age: tribal, ancient or medieval. Ages depend on local conditions, so neighbors can be centuries apart.

## Milestones

### M0: Foundations

Goal: a seed goes in, Rust counts years in a worker, and the page shows the year.

Jobs:

1. Create the repo layout, the `core` crate and the Vite app.
2. Write `core/src/rng.rs`: seeded ChaCha, with one separate stream per system.
3. Build the `Sim` shell from `contracts.md`: `new`, `year`, `tick`, `state_hash`.
4. Build the Web Worker bridge: `init`, `setSpeed`, `step`, `ready`, `frame`.
5. Write `scripts/golden-run.sh` and the first golden file.
6. Set up Vitest and one Playwright test that sees the year go up.

Done when:

- `cargo test`, `npm test`, the Playwright test and the golden run pass.
- The same seed gives the same `state_hash` in native Rust and in WebAssembly.
- Pause and the three speeds work.

### M1: World and map

Goal: a world worth looking at, before anything lives in it.

- Generate elevation, moisture, temperature, biomes, rivers, regions and place names.
- Draw the pixel map with its biome shades, plus sea, mountain and desert labels.
- Pan, zoom (1x, 2x, 4x, 8x), recenter, and a Terrain map mode.
- Show the world badge with name and seed, and let the user enter a seed.

Done when:

- Over 20 test seeds, land covers 25 to 45% of the map, with at least two landmasses of 100 regions or more.
- Playwright screenshots match at each zoom level, with no blurred map pixels.
- The generation and frame rate targets below are met.

### M2: Tribes and settlements

Goal: people spread across the map, and the log starts writing itself.

- Population grows and shrinks with the food a region can give.
- Tribes wander, settle, split and die out. Droughts happen.
- Camps and villages appear as sprites, with hover tooltips.
- The Chronicle ticker shows the newest events.

Done when:

- Population never goes negative or grows without limit over 4,500 years on 20 seeds.
- Rich river land ends up more crowded than desert or tundra on every test seed.
- Every event has readable text with no missing names.

### M3: Civs and borders

Goal: tribes unite and claim land.

- Tribes become chiefdoms and kingdoms, take a color and emblem, and choose a capital.
- Civs expand region by region, slowed by distance, mountains and water.
- Draw the Political map mode: tint, border and realm names.
- Show the civ panel: header, stats, population line and key events.

Done when:

- Borders redraw without dropping frames at the fastest speed.
- Neighboring civs get different colors whenever one is free.
- Clicking any owned land opens the right civ.

### M4: Relations, war and collapse

Goal: civs rise and fall for reasons a viewer can follow.

- Relations: neutral, trade, allied, rival, at war.
- Wars move regions between civs and end in peace, conquest or exhaustion.
- Large or unstable civs can split, lose provinces or collapse.
- Add relations to the civ panel and callouts on the map for major events.

Done when:

- The history targets for collapse and dominance below are met.
- Every war has a start and an end event, and every ended civ has an event that says why.

### M5: Ages and uneven development

Goal: the tribal, ancient and medieval ages feel different.

- Knowledge grows with population, trade and contact, and can be lost in a collapse.
- Each age changes food, army strength, range and settlement sizes.
- Walled towns and castles appear.
- Show the age track, and the age in the civ panel.

Done when:

- The history targets for ages below are met.
- On most test seeds, two ages exist at the same time for at least 1,000 years.

### M6: Finish version 1

Goal: something you can leave running and enjoy.

- The full Chronicle drawer: search, filters by type and civ, grouping by century, jump to place.
- Keyboard: Space to pause, H for the log, / for search.
- Balance pass across 100 seeds.
- Speed, memory and size pass. Write `THIRD_PARTY.md` and a README.

Done when:

- All targets below are met.
- A 4,500-year run at the fastest speed finishes with no errors and no growing memory use.

## Version 2: from tribes to the space age

Source: `VISION.md`, Part 2, every list except "Cut for now". The run is now 5,500 years, to about 2,500 CE.

Every system is one file with one state, one effect on civs and its own random stream, so many agents can work at once. `docs/agents.md` has the rules.

| Core system | File | From the vision |
|---|---|---|
| Ages and tech paths | `learning.rs` | Catching up, different tech paths, resources decide who industrializes |
| Faiths | `faith.rs` | Religions, sects, holy wars, ideologies |
| Politics | `politics.rs` | Government types, revolutions, elites and treasury |
| Dynasties | `dynasty.rs` | Rulers, royal marriages, succession wars |
| Economy | `economy.rs` | Resources, money, banks, crashes, industry, development |
| Routes | `routes.rs` | Caravans, sea lanes, railways, highways, air |
| Voyages | `voyages.rs` | Age of sail, colonies, contact shock, independence, isolation |
| Works | `works.rs` | Wonders, canals, walls, dams |
| Memory | `memory.rs` | Ruins, archaeology, myths, one-sided histories, betrayal remembered |
| Climate | `climate.rs` | Climate eras, pollution and warming |
| Disasters | `disasters.rs` | Volcanoes, tsunamis, plagues |
| Folks | `folk.rs` | Culture drift, languages, migrations, old names |
| Genius | `genius.rs` | Great people, golden ages, dark ages |
| Blocs | `blocs.rs` | Coalitions, unions, world wars, nuclear scars |
| Warfare | `warfare.rs` | Military eras from spears to drones |
| Space | `space.rs` | Information age cascades, satellites, Moon, Mars, colony ships |

The page gets one feature per file in `web/src/features/`: map modes, land states, night lights, routes, sites, space, timeline, graphs, city, people, music and alerts. The sprites and the older panels are extended too. Zooming in past 2x shows the land in 3D, added on request on 2026-12-17: see `docs/art-direction.md`.

**Less detail far away** is not built. What you look at must never change what happens, or the same seed would stop giving the same history, and a tick is fast enough without it.

Done when: every target below holds, all tests pass, and a full run in the browser is smooth.

## Targets

### Speed and size

Measured on the development machine on 2026-12-17, with version 2. World generation was measured with version 1.

| What | Target | Measured |
|---|---|---|
| World generation | under 3 s | page ready in under 1 s |
| One tick, average | under 10 ms | about 0.35 ms, native build |
| One tick, worst | under 40 ms, which is the limit at 25 years per second | 3.8 ms, the slowest of 100 worlds, native build |
| Drawing while panning | 60 fps at 1920 x 1080 | 60 fps flat and in 3D, at 1600 x 900 and 250 years per second. 95% of frames took under 25 ms |
| Page memory after 5,500 years | under 400 MB | 326 MB for the page's process, of which 20 MB is page data |
| First download, without fonts | under 2 MB compressed | 0.73 MB at most |

The frame rate was measured by hand in a browser with a graphics card (Radeon RX 470). The Playwright browser draws without a graphics card and reaches only about 20 fps, so its tests just catch big slowdowns.

Speeds: paused, 1, 5 and 25 years per second. A 5,500-year run takes 92, 18 and under 4 minutes.

### History

Checked by a batch test over 100 seeds of 5,500 years each. Histories are chaotic, so each target must hold on at least 90% of seeds. The limit of 24 civs must always hold.

Run it with `cargo run --release --manifest-path core/Cargo.toml --example batch -- 20`. To read a history as text, use `--example chronicle -- 42`.

The last column is the share of 100 seeds that met the target (seeds 9001 to 9100, which were not used for tuning).

| What | Target | Met by |
|---|---|---|
| Civs past the tribe stage, after the first 1,500 years | 4 to 24 alive | 100% |
| First ancient civ | between 2,500 and 1,200 BCE | 100% |
| First medieval civ | between 200 and 1,000 CE | 96% |
| First civ in the age of sail | between 1,250 and 1,700 CE | 100% |
| First industrial civ | between 1,600 and 1,950 CE | 100% |
| First modern civ | between 1,750 and 2,050 CE | 100% |
| First civ in the information age | between 1,850 and 2,150 CE | 100% |
| First civ in the space age | between 1,900 and 2,250 CE | 100% |
| Civs still tribal when the first medieval one appears | at least 1 | 95% |
| Civs that collapse or are conquered | at least 8 per run | 100% |
| One civ holding over 70% of land | never longer than 300 years | 100% |
| Two ages at the same time | at least 1,000 years | 100% |
| Rich land against poor land | more than 3 times as crowded | 100% |
| Events | 0.3 to 1.6 per year on average | 100% |

Version 1 allowed 16 civs and 1 event per year. Version 2 has many more systems, and colonies that break free, so both limits were raised.

## Version 3: a living world

Asked for by the user on 2026-12-17, after version 2 was finished.

- More than 10,000 kinds of buildings, seasons, weather, people and animals.
- 18 cultures with their own names, beliefs and building traditions, 8 in each world.
- Land shaped by drifting plates, with two cold poles.
- Realms that make plans, fear strong neighbors and join against them (`core/src/minds.rs`).
- A globe view, taken off the "Cut for now" list, and a map mode for the plates.

The history targets are the same as for version 2.

## Testing

- **Golden run:** seed 42, 500 years, must match the saved events exactly.
- **Long run hash:** seed 42, 4,500 years, compares only the final `state_hash`. The golden run ends in 2,500 BCE, before any ancient civ exists, so on its own it would miss changes to later ages. Added in M2.
- **Native against WebAssembly:** the same seed must give the same hash in both.
- **Batch test:** the history targets above. It is slow, so run it at the end of a milestone rather than on every job.

## Risks

| Risk | What we do about it |
|---|---|
| Same seed gives different histories | Follow the determinism rules in `contracts.md`. Compare hashes from M0 onward. |
| Histories are dull or all alike | Run the batch test from M4 and read real logs at every milestone, not only the numbers. |
| One civ snowballs and wins | Distance costs, unrest and splits arrive together with war in M4. |
| Balance work never ends | The history targets decide when it is enough. |
| Worker and page copy too much data | Send region-level arrays and changed records only, as set out in `contracts.md`. |
| Event text repeats | Several templates per event, picked with the seeded generator. |
| Scope grows | Anything in the list below waits until after M6. |

## Version 4: a round world and its own window

Branch `v4/round-world`, finished 2026-12-17.

- **Every year is drawn.** The simulation runs one year, then waits until the page has drawn it. Before, a slow machine showed up to 17 years in one picture. On a machine without a graphics card, 25 years per second now becomes as many as it can draw.
- **Realms crumble.** When an empire falls, its far lands slip away over about 1 to 90 years instead of all in one.
- **No edge.** The core's map closes up in the east and west: land, weather, realms, roads and wars cross it. The page repeats the map without end.
- **Smoother climate.** Winds turn gradually from one latitude to the next, so forests no longer end in straight lines.
- **Its own window.** `npm run app` in `web/` starts the game with the installed Electron 43 (`app/main.js`). It loads only its own files.

Checked: all core tests, golden run (updated on purpose), 60 worlds with every target above 90%, 237 unit tests, 58 browser tests on a real graphics card.

## Version 5: the god game

Branch `v5/god-mode`, finished 2026-12-17. Asked for by the user: "be the god of one people, act in a year, skip 200 years, see the result". What it is and how it was measured is in `docs/god-mode.md`.

- The core has a new folder, `core/src/gods/`. The golden run did not change.
- Nudges and going back are off the "Cut for now" list. The rest of it stays cut.
- `IDEAS.md` and `GOD-IDEAS.md` now mark which ideas work. The rest comes in waves.

## Version 6: a proper civ sim (in progress, paused 2026-12-18)

The god game stays as an optional extra; new work goes into the simulation itself. Player research behind the choices is in `player-research.md`. Contract version 5.

Done and merged:

- How wars are fought (`campaigns.rs`): war goals, peace terms and vassals, generals, winter, supply, passes, mercenaries, levies, guerrillas, spies, ransom, last stands, buffer states, peace conferences, pirates, blockades, storms, straits, and a temperament per realm.
- Food, health and resources (`livelihood.rs`): mines that run out, gold towns, crops that spread, terraces, canals, granaries, fishing, medicine, quarantine, cholera, scurvy.
- Why things happen: events carry a `cause` and a `why`, fallen realms say how long they lasted, collapses take the shape of their cause, civil wars with two capitals, guards who choose the ruler.
- Nomads (`nomads.rs`), world settings and the check that rejects broken worlds.
- Diplomacy (`envoys.rs`) and the land (`landscape.rs`).
- Page: the recap panel with awards, the story panel (age cards, bookmarks, photo mode, screensaver), why lines and cause links.

Paused mid-job, saved on branches, not tested and not merged:

- `wip/armies-on-the-map`: armies, sieges and battles on the map. The contract (`Army`, `Battle`, `Changes.armies`, `Changes.battles`) is in; the core sends empty lists until this lands.
- `wip/daily-life`: ordinary people in the city panel. Waiting on: computing `CivDetail.life` (`Livelihood` in `contracts.md`) in the core instead of guessing on the page, a browser test that runs in the normal suite, and moving `portrait` out of `people-face.ts` into a shared module. The contract text is in; `contract.rs` and `contract.ts` don't have `life` yet.

Next after those: idea sections with nothing built yet (wars you can see is the armies branch; ships at war on the map; sound; secrets and fun), then the rest of `IDEAS.md`.

## Not built

Saving a world nobody plays in, editing the world and phone layouts. The "Cut for now" list in `VISION.md` stays out of version 2 as well.

Saving is less of a loss than it sounds: the same seed on the same version always replays the same history.

## Decisions made

Approved on 2026-12-16 and written into `CLAUDE.md`:

1. **Fonts.** Instrument Sans and EB Garamond are allowed under the SIL Open Font License 1.1. The exception covers fonts only.
2. **mold config.** It lives in `.cargo/config.toml` at the repo root, because Cargo looks for its config from the folder you run it in. mold only affects native builds, not WebAssembly.
3. **Array views.** Views are used inside the worker. Full map arrays are copied to the main thread once, at startup. See "How map data crosses" in `contracts.md`.
4. **Event fields.** Events also carry `id` and `major`.

Approved at the same time, recorded only in these docs:

5. **Long run hash.** A 4,500-year check is added next to the golden run in M2.
6. **Figma differences.** The list at the end of `art-direction.md` stands.
