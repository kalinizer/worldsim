# Working on one system

Many agents work at the same time, each in its own git worktree and branch. Follow these rules and the pieces fit together.

## Rules for everyone

- Read `CLAUDE.md` first, then the parts of `VISION.md` and `docs/contracts.md` that your job names. They all apply.
- **Touch only the files your job lists.** If you need a change anywhere else, do not make it. Describe it in your final report instead.
- Never change `contract.rs`, `contract.ts` or the docs. Never run `scripts/golden-run.sh --update`. The golden tests will fail on your branch, because history changes; that is expected and the orchestrator handles it.
- No new dependencies. No copied code from other projects. No network access. No `unsafe`.
- The machine is shared: use `CARGO_BUILD_JOBS=2`, never start more than one heavy command at a time, and never stop processes you did not start.
- Small, clear code in the style of the files around it: short functions, comments that say why, doc comments on public things. No dead code, no "TODO".
- Commit on your branch, with clear messages. End each message with the line `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Do not merge, push or switch branches.
- Finish with a short report: what it does, what you checked and the numbers you saw, what you could not do, and changes you need in other files.

## Core systems (`core/src/<system>.rs`)

Each system has a state struct in `History`, a `begin_<system>` that runs once, a yearly step, and a `<system>_effect`. The order of the year is in `History::tick`.

- **Read anything, write your own.** You may read every field of `History`. Write only your own state, the shared fields the comments in `history.rs` say are yours, and shared things through their helpers: `log`, `mark_key`, `mark_epoch`, `add_person`, `end_person`, `add_site`, `end_site`, `set_state`, `rename_settlement`, `found_settlement`, `give`, `move_capital`, `collapse`, `set_status`, `make_peace`. Make a private helper of another system `pub` only if your job says so.
- **Push on other systems through effects.** `effects.rs` combines every `<system>_effect` once a year. Keep them mild: stability within ±0.1 in normal times and ±0.25 in a crisis, multipliers between 0.7 and 1.4 unless the job says otherwise. Fourteen systems add up.
- **Other systems are still empty on your branch.** Their fields hold neutral values, such as government 0, faith 0 and wealth 1. Work with neutral values and get better when they are filled: check with `if`, never assume.
- **All state counts.** Everything you store goes into your `hash`. The same map seed and history seed must give the same history. Use only your own dice from `self.dice`, `BTreeMap` or `Vec` instead of hash maps, `libm` for `pow`, `exp` and `sin`, and the lowest id to break ties. No clock, no threads, no `usize` from the dice.
- **Ids end but never return.** A civ can die in any year, also in the middle of a tick: check `is_alive`, and drop dead ids from your state.
- **Events** are the story. Each one is at most 120 characters, ends with a period, wraps names of civs, towns, people and faiths in `*asterisks*`, names at least one civ, and has no double spaces. Write 3 or more variants for common events, in the plain, dry voice of the existing ones. No em dashes. `major` is for things a viewer should notice (a few per century for the whole world). `mark_epoch` is for world firsts (a handful per age). Your system should add about 20 to 150 events over 5,500 years unless the job says otherwise. Log only what a reader would care about.
- **Keep it cheap.** The whole tick takes 0.2 ms. Yours may add about 0.1 ms on average and 2 ms at worst. Do big scans every few years, staggered by id.
- **Ages:** `civ.age` 0 to 7 and `civ.knowledge` 0.0 to 7.99, where the whole part is the age. On the current branch, the first civs reach Sail around 1500, Industrial 1800, Modern 1940, Information 2030 and Space 2100, and laggards come later. History runs to 2,500 CE.

Check your work:

```bash
cd core
CARGO_BUILD_JOBS=2 cargo test --test history      # rules that must hold every year
CARGO_BUILD_JOBS=2 cargo test --test <system>     # yours
CARGO_BUILD_JOBS=2 cargo clippy --all-targets     # no warnings from your files
cargo fmt
CARGO_BUILD_JOBS=2 cargo run --release --example chronicle -- 42 5500 --major   # read the story
CARGO_BUILD_JOBS=2 cargo run --release --example batch -- 10 1                  # worlds must stay healthy
CARGO_BUILD_JOBS=2 cargo run --release --example diff_runs -- 42 5500               # find the first year two runs of a seed differ
CARGO_BUILD_JOBS=2 cargo run --release --example mapscore -- 1 2 3                 # land, rivers and biome spread per map seed
```

Write `core/tests/<system>.rs` with a few tests that drive `Sim` through its public interface (`tick`, `take_changes_json`, `land`, `owners`) over 2 or 3 seeds, and check what your job promises. Read the actual events your system writes, in at least 3 seeds, and fix what reads badly or repeats.

## Page features (`web/src/features/<feature>.ts`)

`web/src/feature.ts` explains what a feature gets and what it returns. `web/src/features/index.ts` lists them all and is already set up.

- A feature makes its own elements with `make` from `ui/dom.ts`, and imports its own stylesheet next to it (`<feature>.css`). It never edits `index.html`, `style.css` or `main.ts`, and never imports another feature. Split large ones into files that start with the feature's name.
- The page only reads the world. It never changes or guesses simulation state.
- **No randomness**: no `Math.random`. Where something should look varied, derive it from ids with a small hash function in your own file.
- **The past:** `draw(view)` may get a moment in the past. Use `view.year` with `openedYear`, `builtYear` and the matching end years to decide what to show, and `view.lands` for region data.
- **Many records arrive later.** On your branch the core still sends empty lists for faiths, folks, persons, routes, sites and blocs, and neutral region arrays. Build against the contract, and test with records you make up in tests. To look at it in a browser, add fake data in a test page or through the test only, never in shipped code.
- **Speed:** `frame` and `draw` run up to 30 times per second. Do nothing when nothing changed. Animations use `map.animate`, stop when nothing is visible or the sim is paused, and never redraw more than needed. Respect `prefers-reduced-motion`.
- **Pixels:** map art is drawn in cells with `pixelTexture` and the palette, nearest neighbor, never smooth. Panels use the CSS variables, the type styles and the plain voice of the existing panels. Everything works with the keyboard, has a visible focus, and has an accessible name.
- **3D:** past 2x the map is drawn in 3D. What you put on the `land` and `ground` layers is painted onto the hills, and `air` and `sky` hang over them. Things that should stand up, such as a ship, need `map.addProps`, which swaps your flat sprites for solids. Use `map.camera.bounds`, `toMap` and `toPage` instead of working with the zoom yourself.
- **Globe:** zoomed all the way out, the flat map is wrapped around a ball. Use `map.toMap` for the pointer, not `map.camera.toMap`, so your feature works there too. `sky` is not shown on the globe.
- Panels must also work in a window 700 pixels wide.

Check your work from `web/`:

```bash
npx tsc
npx vitest run
npx playwright test e2e/<feature>.spec.ts --workers=1     # if you wrote one; use port from PORT, see playwright.config.ts
```

New sprite grids go into `web/src/gallery-logic.ts` too, so they can be looked over at `/gallery.html` on the dev server.

Write `web/tests/<feature>.test.ts` for the logic. Keep logic in plain functions that need no browser. Take screenshots with Playwright into `test-results/` and look at them before you finish.
