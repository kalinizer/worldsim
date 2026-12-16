# Build plan

Status: **approved 2026-12-16**
Current milestone: **V2, all eight ages** (version 1, M0 to M6, finished 2026-12-16)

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

The page gets one feature per file in `web/src/features/`: map modes, land states, night lights, routes, sites, space, timeline, graphs, city, people, music and alerts. The sprites and the older panels are extended too.

**Less detail far away** is not built. What you look at must never change what happens, or the same seed would stop giving the same history, and a tick is fast enough without it.

Done when: every target below holds, all tests pass, and a full run in the browser is smooth.

## Targets

### Speed and size

Measured on the development machine on 2026-12-16.

| What | Target | Measured |
|---|---|---|
| World generation | under 3 s | page ready in under 1 s |
| One tick, average | under 10 ms | 0.15 ms, native build |
| One tick, worst | under 40 ms, which is the limit at 25 years per second | 1.8 ms, native build |
| Drawing while panning | 60 fps at 1920 x 1080 | 79 fps at 25 years per second with 14 civs |
| Page memory after 4,500 years | under 400 MB | 304 MB for the whole browser process, of which 9 MB is page data |
| First download, without fonts | under 2 MB compressed | 0.31 MB |

The frame rate was measured by hand in the desktop app's browser pane. The Playwright browser draws without a graphics card and reaches only about 20 fps, so its tests just catch big slowdowns.

Speeds: paused, 1, 5 and 25 years per second. A 4,500-year run takes 75, 15 and 3 minutes.

### History

Checked by a batch test over 20 seeds of 4,500 years each (100 seeds in M6). Histories are chaotic, so each target must hold on at least 90% of seeds. The limit of 16 civs must always hold.

Run it with `cargo run --release --manifest-path core/Cargo.toml --example batch -- 20`. To read a history as text, use `--example chronicle -- 42`.

The last column is the share of 200 seeds that met the target (seeds 8001 to 8200, which were not used for tuning).

| What | Target | Met by |
|---|---|---|
| Civs past the tribe stage, after the first 1,500 years | 4 to 16 alive | 100% |
| First ancient civ | between 2,500 and 1,200 BCE | 96% |
| First medieval civ | between 200 and 1,000 CE | 95.5% |
| Civs still tribal when the first medieval one appears | at least 1 | 94% |
| Civs that collapse or are conquered | at least 8 per run | 100% |
| One civ holding over 70% of land | never longer than 300 years | 100% |
| Two ages at the same time | at least 1,000 years | 100% |
| Events | 0.2 to 1 per year on average | 98% |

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

## Not built

Saving and loading, editing the world, phone layouts and a wrapping world map. The "Cut for now" list in `VISION.md` stays out of version 2 as well.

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
