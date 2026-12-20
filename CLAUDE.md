# World history sim

A world history simulator that plays itself. You press start and watch a generated world go from wandering tribes to the space age, with civilizations rising, falling and developing unevenly, and a history log that writes itself.

Versions 1 to 5 are finished. Together they cover everything in `VISION.md` up to the space age, except the "Cut for now" list, which stays cut. Version 3 added cultures with their own buildings, seasons, drifting plates, realms that plan, and the globe. Version 4 made the map go around without an edge and added the app window. Version 5 added the god game: look after one people, act, skip centuries and read what came of it.

## Read first

- `VISION.md` — the full vision, from the user. The master reference for what to build.
- `docs/agents.md` — how to work on one system without getting in the way of the others.
- `docs/build-plan.md` — milestones, targets, risks. Work only on the current milestone.
- `docs/god-mode.md` — the god game, and `docs/inspiration.md` for where its ideas come from. Take no names, characters or text from those stories.
- `IDEAS.md`, `GOD-IDEAS.md` — 2,150 ideas. Tick one only when it works in the game.
- `docs/contracts.md` — data formats between Rust and TypeScript. Never change a contract without the orchestrator approving it and updating that file first.
- `docs/art-direction.md` — palette and sprite rules.
- Figma UI mockup: file key `ItkxTHhyzftgGPKrG9VsPc`. Use it for the UI panels, colors and type. The map in it is reference only.

## Stack

- `core/`: Rust simulation, compiled to WebAssembly with wasm-bindgen and wasm-pack. No browser code here.
- `web/`: TypeScript + Vite. PixiJS draws the map, plain HTML/CSS draws the UI panels.
- `app/`: a small Electron program that shows the built page in its own window. No game code here.
- The core runs inside a Web Worker. The main thread only renders and handles input.
- Dev machine: CachyOS, 16 GB RAM, hard disk. Keep dependencies few and builds small.

Not allowed in version 1: Bevy, any server, networking, extra game engines.

## Commands

```
# core
cargo test --manifest-path core/Cargo.toml
wasm-pack build core --target web --out-dir ../web/src/core-pkg

# web
cd web && npm install
npm run dev          # local dev server
npm run app          # the game in its own window (needs electron43)
npm test             # Vitest
npx playwright test  # end-to-end and screenshots

# determinism check
scripts/golden-run.sh   # seed 42, 500 years, must match saved events
```

Use the mold linker for Rust builds (set in `.cargo/config.toml` at the repo root, so it applies when commands run from there).

## Hard rules

1. **The core owns all state.** The browser reads world data and never changes it.
2. **One tick = one year.** Speed controls only change ticks per second.
3. **All randomness comes from `core/src/rng.rs`** (seeded ChaCha). No `rand::thread_rng`, no `Math.random`, no time-based seeds anywhere. The one exception: when a new run starts without a history seed, the page picks one with `crypto.getRandomValues` (`freshHistorySeed` in `web/src/seed.ts`) and hands it to the core like any other setting, so saves and share links carry it.
4. **Same seeds, same history.** A world has two seeds: the map seed makes the land, rivers and starting peoples; the history seed drives every choice and roll after that. The same pair always gives the same history. Tests and the golden run use fixed pairs (the golden run uses 42 for both). Any change that alters the golden run's output must say so in its summary and update the saved golden file on purpose, never by accident.
5. **Ids are never reused.** Dead civs and cities keep their ids forever.
6. **Map data is read as typed array views** into WebAssembly memory, inside the worker. Full map arrays are copied to the main thread once, at startup. After that only the small region arrays are sent. Don't copy whole arrays every frame.
7. **Nobody plays, nothing changes.** Without an act, the god systems must not touch history. Saved games are the seeds and the list of acts, so the numbers of acts, laws and gods never change.
8. **Events cross as a small list per tick**: id, year, type, civs involved, region, a `major` flag, short text written by the core.
9. **Stay in your lane.** A job on `web/` never edits `core/`, and the other way round, unless the job says so.

## Art rules (pixel art)

- The map is pixel art: each map pixel gets a biome color, like a WorldBox-style world.
- Render with nearest-neighbor scaling. The flat map uses whole-number zoom only (1x, 2x, and 4x, 8x when 3D is off). Never smooth or blur pixels.
- Zoomed in past 2x, the land is low-poly 3D in the style of the first PlayStation (`web/src/map/deep/`): drawn small, then enlarged with hard pixels. See "The land in 3D" in `docs/art-direction.md`.
- Use only colors from `docs/art-direction.md`. No new colors without updating that file.
- Sprites are 16x16 for settlements and 8x8 for small markers and units, drawn as color-index grids in code (`web/src/sprites/`), using the palette only.
- Settlement sprites grow by age and size: camp, village, town, walled town, castle.
- Buildings follow the culture of their people (`web/src/map/deep/traditions.ts`). Never make one culture the default.
- Civ colors show as a tinted overlay on owned pixels plus a solid border.
- No AI-generated images. Placeholder blocks are fine until a sprite exists.
- UI panels stay clean and modern over the pixel map, following the Figma file: dark see-through panels, brass accent, Instrument Sans for UI, EB Garamond for place names.

## How work is done

- The orchestrator splits each milestone into small jobs and reviews every change.
- Each job states: the files it may touch, the contract it follows, and the test that proves it's done.
- A job is done only when `cargo test`, `npm test` and the golden run all pass.
- One branch per job, small commits, clear messages. The orchestrator merges.
- If a contract seems wrong, stop and report it. Don't work around it.

## Licensing

- Code may be copied only from MIT, Apache-2.0, ISC, BSD or CC0 sources, with the credit notice kept in `THIRD_PARTY.md`.
- Fonts may also use the SIL Open Font License 1.1 (Instrument Sans, EB Garamond), with the license kept in `THIRD_PARTY.md`.
- GPL projects (Freeciv, Veloren and others) are for ideas only. Never copy their code.
- Seshat and D-PLACE data are non-commercial only. Don't ship their data.
- Asset packs must be CC0, and only one pack at a time so the style stays consistent.
