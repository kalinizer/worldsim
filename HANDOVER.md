# Handover: world history sim

Date: 2026-12-19
Branch: `agent/daily-life`
Latest feature commit before this handover: `b2751e0`
Working tree: clean once this file is committed.

## Where the work stopped

The last session resumed the 50-agent feature wave after most subagents failed
with provider balance errors. It finished, fixed and committed:

- 4 core features (idea 0094 volcanic winters, 0381 tech secrets, 0582
  illegitimate heirs, 0809 orbital solar farms) plus supporting event-wording
  guards.
- 10 standalone web feature modules with pure helpers/tests.
- Recovery of the failed agents' partial work: fixed a broken `learning.rs`
  edit, completed the partial `dynasty.rs` illegitimacy implementation, reverted
  an empty `people.rs` edit, and fixed several broken tests from web agents that
  errored mid-write.

No background jobs are running. Work stopped here to write this handover and
push to GitHub.

## Commits on `agent/daily-life`

Newest first:

- `b2751e0` Add standalone web feature modules for chronicle, comparisons and sharing
- `26f5781` Add volcanic winters, illegitimate heirs, tech secrets and solar farms
- `6579539` Add a second wave of history systems from WORLD_SIM
- `7208e4a` Add a wave of history systems from the 1000-idea list
- `2df2ecc` Let locust swarms eat the harvest
- `c46d7b7` Graph the furthest age the world has reached
- `c4f9b33` Let the watcher save the log and hide the interface
- `2e0f864` Show only what the core says about daily life
- `0d48c87` Keep life history in step with population and report honest staples
- `bbce103` Merge remote-tracking branch `origin/main` into `agent/daily-life`

### `26f5781` — core ideas and fixes

| Idea | Feature | Files |
| --- | --- | --- |
| 0094 | Volcanic winters after great eruptions chill harvests worldwide | `core/src/climate.rs` |
| 0582 | Rulers' children born out of wedlock can inherit only after legitimate kin, raise succession-dispute odds, and log a court event | `core/src/dynasty.rs` |
| 0381 | Later discoveries can be kept as state secrets, slowing copying until stolen or spread | `core/src/learning.rs` |
| 0809 | Orbital solar farms beam power home after a station is built | `core/src/space.rs`, `core/tests/space_solar_power.rs` |

Supporting fixes in the same commit:

- `core/src/history.rs`: central 120-character clamp for event text when very
  long realm or town names push a line past the limit.
- `core/src/routes.rs`, `core/src/blocs.rs`, `core/src/warfare.rs`: guarded
  long-name variants for route cuts, war-end treaties and war lines.

The four new core features consume or shift RNG streams and change history, so
the golden snapshots are stale by design. Do not update them without the
orchestrator reviewing the history change.

### `b2751e0` — standalone web modules

All are pure modules that derive data only from the store/contract. They are
not wired into `features/index.ts`, `main.ts`, `store.ts` or any UI yet.

| Idea | Module in `web/src/features/` | Test in `web/tests/` |
| --- | --- | --- |
| 0841 | `chronicle-markdown.ts` (`chronicleMarkdown`, `chronicleHtml`, `chronicleFileName`) | `chronicle-markdown.test.ts` |
| 0890 | `compare-civs.ts` | none yet |
| 0899 | `event-heatmaps.ts` | none yet |
| 0464 | `language-tree.ts` | `language-tree.test.ts` |
| 0467 | `proverbs.ts` | `proverbs.test.ts` |
| 1156 | `seed-share.ts` | `seed-share.test.ts` |
| 0918 | `stats-csv.ts` | `stats-csv.test.ts` |
| 1312 | `story-cards.ts` | `story-cards.test.ts` |
| 1256 | `accessibility-settings.ts` | `accessibility-settings.test.ts` |
| 0912 | `watch-notes.ts` | `watch-notes.test.ts` |

### Earlier work on this branch

- `7208e4a` (wave 1): ideas 208, 297, 299, 322, 392, 413, 495, 497, 514, 542,
  734, 772, 790, 914, plus tests and the faith panel. Faith panel is wired in
  `web/src/features/index.ts` (opens with `i`, closes with Escape).
- `6579539` (wave 2): ideas 0053, 0092, 0121, 0300, 0435, 0456, 0596, 0688,
  0712, 0720, 0785, 0803, 0806, 0827, 0862, plus 15 new test files and expanded
  `web/e2e/faith.spec.ts`.
- `0d48c87`, `2e0f864`: original daily-life job fixes in `customs.rs`,
  `city-life*.ts`, `city-life.spec.ts`; see `AGENT-REPORT.md` (local, git-excluded).
- `c4f9b33`: chronicle text export (946) and screenshot mode (947).
- `c46d7b7`: furthest-age graph (917).
- `2df2ecc`: locust swarms (770).

## Verified already present before this work

The following ideas were checked and did not need edits:

- 0726 Nomad confederations: `core/src/nomads.rs` (khan-led unification,
  succession/collapse paths, hashed state, existing tests).
- 0492 Myths that grow in retelling: `core/src/memory.rs` (`Myth`,
  `legend`/`retell`, hashed state, existing tests).
- 0440 Cultural golden ages raising art/wonder output: `core/src/genius.rs`
  and `core/src/works.rs`.
- Ruler assassinations/murder: `core/src/dynasty.rs` (`Cause::Murder`, mourn
  events, palace-guard path; tracked in IDEAS.md as ruler idea 408).
- 0127 Forest shrink/regrowth: `core/src/livelihood.rs` per-region `wood`.
- 0709 Hostage diplomacy: `core/src/envoys.rs` (`Hostage`, release, warmth and
  war-odds effects).
- 0755 Virgin-soil epidemics/contact shock: `core/src/voyages.rs` +
  `core/src/livelihood.rs`.
- 0831 Kingdom lifespan in collapse/conquest wording: `core/src/unrest.rs`,
  `war.rs`, `warfare.rs`, web facts/e2e.
- Earlier verified: fossil-water oases, crop rotation, climate graph, ambiguous
  radio signal, volcanic chains, fishery collapse, random war targets, chariots
  before cavalry, transhumance.

## Verification status

Run in this session:

- `cargo fmt --manifest-path core/Cargo.toml --check`: clean.
- `CARGO_BUILD_JOBS=4 cargo clippy --manifest-path core/Cargo.toml --all-targets`:
  clean.
- `cd web && npx tsc --noEmit`: clean.
- `cd web && npx vitest run`: 385 passed, 1 failed. The only failure is the
  expected stale snapshot `tests/core.test.ts > WebAssembly gives the same
  golden run as native Rust`.
- `CARGO_BUILD_JOBS=4 cargo test --manifest-path core/Cargo.toml --test space_solar_power`:
  2 passed.

Not run this session:

- Full `cargo test` / `--release --no-fail-fast`. Expected failures are
  `golden_run_matches` (`core/tests/golden.rs`) and `golden_long_run_matches`
  (`core/tests/history.rs`) because history changed. Never update
  `core/tests/golden/` outside an approved golden update.
- Full Playwright suite. Earlier wave 1 targeted runs passed 7/7 (faith,
  city-life, graphs, map-modes, chronicle-export). `AGENT-REPORT.md` claims
  `e2e/city-life.spec.ts` was fixed; re-run it to confirm (line 40 now uses
  `.first()`).
- `cargo run --release --example batch -- 10 1` health check after the latest
  features.

## Remaining work from the failed 50-agent wave

Subagents returned `Insufficient Balance`; do not assume the same model can
spawn 50 workers until quota is restored. Remaining unimplemented core ideas
and intended files:

- 0704 Independence guarantees — `core/src/diplomacy.rs`
- 0321 Coin debasement — `core/src/economy.rs`
- 0479 Holy cities — `core/src/faith.rs`
- 0733 Forced deportations — `core/src/folk.rs`
- 0063 River names — `core/src/names.rs`
- 0525 Rebels join a neighbor — `core/src/realms.rs`
- 0229 Bridges at crossings — `core/src/works.rs`
- 0061 Map quality score — `core/src/worldgen.rs`
- 0499 Religious festivals — `core/src/customs.rs`
- 0714 Alliance webs — `core/src/blocs.rs`
- 0331 Economic golden ages — `core/src/effects.rs`
- 0613 Genealogy export — `core/src/records.rs`
- 0072 Ocean currents — `core/src/plates.rs`
- 0705 Rival pairs — `core/src/minds.rs`
- 0574 Great generals — `core/src/people.rs`
- 0188 Famine severity scaling — `core/src/livelihood.rs`
- 0289 Road tolls — `core/src/routes.rs`
- 0804 Forgotten land — `core/src/voyages.rs`
- 0721 Ultimatums before war — `core/src/war.rs`
- 0642 Levies vs standing armies — `core/src/warfare.rs`

Remaining web ideas from the failed wave:

- 0842 Hall of fame
- 0889 Region hover card
- 0940 Nested tooltips / glossary terms
- 0845 Obituaries for civs
- 0928 Region timeline strip
- 0572 Dynasty tree view
- 0832 Century chapter summaries (partly covered by `story-cards.ts`)
- 0941 Glossary

Notes for the diff/wiring agent:

- Wire the ten standalone web modules into `features/index.ts` / panels and
  keep each feature isolated (do not cross-import other features; shared helpers
  live in `web/src/ui/` or `web/src/sprites/`).
- Follow `docs/art-direction.md` palette/type; no invented simulation state.
- Existing known expected test failures are only the golden snapshot tests.
- `AGENT-JOB.md` and `AGENT-REPORT.md` are present in the working tree but are
  excluded via `.git/info/exclude`, so they are not in Git history.
- `/home/alkan/Downloads/WORLD_SIM.md` and `CLAUDE(1).md` are outside the repo
  and have not been copied in.

## Push status

The repository currently has no GitHub remote. `origin` points to a local
scratch workspace:

`/home/alkan/.config/Claude/scratch-workspaces/1215b9b1-2c18-46ac-a757-478bbdf49580/227f1bc6-4323-4fe6-a923-d924504d5927/scratch-2026-12-16-64df85`

There is no `gh` CLI, no GitHub token/config and the local SSH key is not
authorized by GitHub (`git@github.com: Permission denied (publickey)`).
Pushing to GitHub needs the target repository URL and auth (add the SSH key or
provide a token). Once available:

```bash
git remote add github git@github.com:<owner>/<repo>.git
git push -u github agent/daily-life
```
