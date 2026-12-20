# World history sim

Press play and watch a generated world go from wandering tribes to the space age. Civilizations rise, trade, pray, fight and fall on their own, and the history log writes itself.

It covers 3,000 BCE to about 2,500 CE in eight ages: tribal, ancient, medieval, sail, industrial, modern, information and space. Nothing stops the clock after that, but the balance is only tuned up to there.

From far away the map is flat pixel art. Zoom in and it becomes low-poly 3D land with hills, woods, towns and traffic. Zoom all the way out and it is a globe, with day, night and city lights.

Every world is its own:

- **Land** is shaped by drifting plates. Mountains rise where they push together, seas open where they part, and volcanoes and earthquakes follow their edges.
- **Cultures:** 8 of 18 settle in each world, each with its own names, beliefs and way of building. Chinese halls, Sahel mud palaces, Maya pyramids, Khmer towers and Mongol yurts all have their place, and every people builds a little differently: there are more than 10,000 kinds of house.
- **Realms think ahead.** Each one has a plan, such as settling free land, taking a weak neighbor or arming against a strong one, and they band together against whoever gets too powerful.
- **Seasons and weather** pass over the map, with snow, autumn woods, rain, herds and birds.

## Be a god

Press B to look after one people. Time stands still while you send a dream, bless a harvest or give a commandment. Then skip 200 years and read what became of them, and what your acts led to. Laws change their meaning, other gods have plans of their own, and you can go back and try again. More in `docs/god-mode.md`.

## Start it

You need [Rust](https://rustup.rs) with the `wasm32-unknown-unknown` target, [wasm-pack](https://github.com/wasm-bindgen/wasm-pack), the mold linker and Node.js. Run these from the root of this repo:

```bash
cd web
npm install
npm run core
npm run dev
```

Then open http://localhost:5173. Run `npm run core` again whenever something in `core/` changes.

### In its own window

With Electron 43 installed (on Arch: the `electron43` package), this starts the game as a program of its own, always with the graphics card:

```bash
cd web
npm run app
```

F11 switches to the whole screen. The window remembers its size.

## Use it

| Do this | To |
|---|---|
| Space | Pause or play |
| Speed buttons | Run 1, 5 or 25 years per second. All 5,500 years take under 4 minutes at the fastest speed. |
| Drag, scroll | Move and zoom the map. East and west have no end. Past 2x the land turns 3D. Zoom all the way out for the globe. |
| E | Globe or flat map. Drag the globe to spin it. |
| 3D button | Keep the map flat at every zoom, or allow 3D again |
| Click a realm | See its people, history, rulers and neighbors |
| Click a town | See it from above, with its own history |
| Map mode buttons | Color the map by realm, religion, people, wealth or development, or show the drifting plates |
| V, Shift+V | Next or previous map mode |
| Point at a town | See its name, owner and size |
| H | Open or close the Chronicle, the full history log |
| / | Search the Chronicle |
| G, P, T, O | Graphs, people, timeline and space |
| N | Night: follow the clock, always, or off |
| W | Seasons and weather on or off |
| D | List of wonders and ruins |
| L | List of realms, sortable by any column |
| U | Screenshot mode |
| ? | Every keyboard shortcut |
| B | Be a god, and open or close the god panel |
| M | Music on or off. It changes with the ages. |
| A | Choose which moments pause the clock |
| Escape | Close the open panel |
| Click the world name | Visit another world by its seed |

A world has two seeds. The map seed makes the land, rivers and starting peoples; the history seed decides everything they do. Every new run of a map gets a fresh history seed, so the same map plays out differently each time; the world badge shows both. The same pair always gives the same history, on every computer. Add `?seed=9127` to the address to share a map, or `?seed=9127&history=55` to share one history of it. Saves and share links keep the history seed.

## How it works

- `core/` holds the simulation, written in Rust and compiled to WebAssembly. It owns everything that happens.
- `web/` holds the page: PixiJS draws the flat map, `web/src/map/deep/` draws the land in 3D, `web/src/map/globe.ts` draws the globe, and plain HTML draws the panels. The core runs in a Web Worker, so the page stays smooth.
- `app/` holds the small Electron program around the page.
- `docs/contracts.md` describes the data that crosses between the two.
- `docs/art-direction.md` holds the colors, type and sprite rules.
- `docs/build-plan.md` holds the milestones and targets.

## Check it

```bash
cargo test --manifest-path core/Cargo.toml   # rules that must hold in every year
scripts/golden-run.sh                        # the same seeds still give the same history
cd web && npm test                           # page logic, and a full history through WebAssembly
cd web && npx playwright test                # the page in a real browser
```

Two more tools help with balance:

```bash
# Do 100 worlds meet the history targets?
cargo run --release --manifest-path core/Cargo.toml --example batch -- 100

# Read the history of world 42 as text. Add --major for the highlights.
cargo run --release --manifest-path core/Cargo.toml --example chronicle -- 42
```

## Credits

See [THIRD_PARTY.md](THIRD_PARTY.md) for the libraries and fonts used.
