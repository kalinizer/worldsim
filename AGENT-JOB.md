# Job: check and finish "daily life" (branch `agent/daily-life`)

You are working on a world history simulator: a Rust core compiled to WebAssembly, and a TypeScript + Vite page. This folder is your own copy of the project. You are on branch `agent/daily-life`. Stay on it.

## Before you start

Read these, in this order, and follow them. They are the project's rules:

1. `CLAUDE.md` (hard rules: all randomness from `core/src/rng.rs`, the core owns all state, the page only reads it, same seed means same history, no new dependencies)
2. `docs/agents.md` (how to work on one system; core rules and page rules)
3. `docs/contracts.md`, the sections `CivDetail` and `Livelihood`

## What this branch is

Ordinary life for each town and realm: the city panel gets an "Ordinary life" block (a person to meet, a farmer's year, letters, meals, holidays, schooling, rights and so on), and the core now works out real numbers for it (`core/src/customs.rs`, shown to the page as `CivDetail.life`). A first helper wrote most of this and was stopped half way. It has never been tested as a whole. Your job is to find out what is broken and fix it.

## Do these, in order

1. **Set up.** `cd web && npm install`, then `npm run core` (builds the WebAssembly; takes about a minute). If Rust, wasm-pack or Node are missing, stop and say so in your report; do not install system packages.
2. **Run every check and write down what fails.**
   - `cargo test --manifest-path core/Cargo.toml --release --no-fail-fast`
   - `cargo clippy --manifest-path core/Cargo.toml --all-targets` and `cargo fmt --manifest-path core/Cargo.toml`
   - in `web/`: `npx tsc --noEmit`, `npm test`
   - in `web/`: `npx playwright test e2e/city-life.spec.ts`
   The two tests `golden_run_matches` and `golden_long_run_matches` are EXPECTED to fail, because `customs.rs` changes history. Leave them failing. Never run `scripts/golden-run.sh --update`.
3. **Fix real failures** in the files this branch added or changed (`core/src/customs.rs`, `core/tests/customs.rs`, `web/src/features/city-life*.ts`, `web/tests/city-life.test.ts`, `web/e2e/city-life.spec.ts`). If a failure is caused by something else, do not fix it: write it in your report.
4. **No guessed facts on the page.** The page may never invent simulation state. Search `web/src/features/city-life*.ts` for anything that works out rights, bondage, schooling, child labour, work hours or life expectancy from a hash or from the age alone. All of it must come from `CivDetail.life`. Where the data is missing, show nothing for that item rather than a guess. Hashing ids is fine for picking a name or a sentence template, not for facts.
5. **The browser test must run in the normal suite.** `npx playwright test e2e/city-life.spec.ts` must pass without any dev server and without `window.store` or `window.map`. Look at `web/e2e/` for how other specs click a town. Take screenshots at 1920 and 700 px wide, look at them, and fix what looks wrong (overlap, cut text, unreadable).
6. **A feature must not import another feature.** `grep -n "from \"\./" web/src/features/city-life*.ts` and check that none of them imports a file of another feature (shared things live in `web/src/sprites/`, `web/src/ui/` or `web/src/map/`).
7. **Check the contract matches.** The `Livelihood` record in `core/src/contract.rs` and `web/src/contract.ts` must match `docs/contracts.md` exactly (same fields, same meaning). If they don't match, fix the code, never the docs.
8. **Text rules.** Events the core logs: at most 120 characters, no `**`, no double spaces, names in `*asterisks*`, no em dashes. Read the events `customs.rs` writes for seeds 42, 7 and 99 with `cargo run --release --example chronicle -- 42 5500` (change the seed), and fix text that reads badly or repeats. Slavery and its end must be written soberly and plainly.
9. **Health check.** `cargo run --release --example batch -- 10 1` must still meet all targets (every line at least 90%). Report the table.

## Do not

- Do not edit `docs/contracts.md`, `CLAUDE.md`, `IDEAS.md` or anything under `core/tests/golden/`.
- Do not add dependencies.
- Do not touch the other systems (`campaigns.rs`, `envoys.rs`, `landscape.rs` and so on) except to fix a compile error your change caused.
- Do not merge into `main`, do not push anywhere.
- Use `CARGO_BUILD_JOBS=4`, and run one heavy command at a time.

## Commit

Commit after each step with a clear message. This machine has the git identity set for this folder already.

## Report

When done (or stuck), write `AGENT-REPORT.md` in this folder:

- what failed at the start (a list)
- what you fixed
- what is still broken and why
- test numbers (cargo, vitest, playwright) and the batch table
- anything you did not understand

Keep it short and honest. "I could not fix X" is a good answer. Do not claim a check passed if you did not run it.
