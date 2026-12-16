# World history sim

Press play and watch a generated world go from wandering tribes to kingdoms and empires. Nobody plays. Civilizations rise, trade, fight and fall on their own, and the history log writes itself.

Version 1 covers 3,000 BCE to about 1,500 CE in three ages: tribal, ancient and medieval. Nothing stops the clock after that, but the balance is only tuned up to there.

## Start it

You need [Rust](https://rustup.rs) with the `wasm32-unknown-unknown` target, [wasm-pack](https://github.com/wasm-bindgen/wasm-pack), the mold linker and Node.js. Run these from the root of this repo:

```bash
cd web
npm install
npm run core
npm run dev
```

Then open http://localhost:5173. Run `npm run core` again whenever something in `core/` changes.

## Use it

| Do this | To |
|---|---|
| Space | Pause or play |
| Speed buttons | Run 1, 5 or 25 years per second. All 4,500 years take 3 minutes at the fastest speed. |
| Drag, scroll | Move and zoom the map |
| Click a realm or town | See its people, history and neighbors |
| Point at a town | See its name, owner and size |
| H | Open or close the Chronicle, the full history log |
| / | Search the Chronicle |
| Escape | Close the open panel |
| Click the world name | Visit another world by its seed |

The same seed always gives the same history, on every computer. Add `?seed=9127` to the address to share a world.

## How it works

- `core/` holds the simulation, written in Rust and compiled to WebAssembly. It owns everything that happens.
- `web/` holds the page: PixiJS draws the map and plain HTML draws the panels. The core runs in a Web Worker, so the page stays smooth.
- `docs/contracts.md` describes the data that crosses between the two.
- `docs/art-direction.md` holds the colors, type and sprite rules.
- `docs/build-plan.md` holds the milestones and targets.

## Check it

```bash
cargo test --manifest-path core/Cargo.toml   # rules that must hold in every year
scripts/golden-run.sh                        # the same seed still gives the same history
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
