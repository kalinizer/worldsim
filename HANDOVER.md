# Handover: world history sim

Date: 2026-12-19
Branch: `agent/daily-life`
Last code commit: `f2bad7d` (`Add handover notes for the current branch`)
Working tree: clean once this docs update is committed.
GitHub: `https://github.com/kalinizer/worldsim` (public), branches `main` and
`agent/daily-life`.

## Read these first

- `docs/feature-status.md` — **the complete feature status index**: every
  implemented, verified-present, remaining and untriaged idea, with counts,
  evidence and the list-number collision warning.
- `docs/feature-lists/1000-game-ideas.md` — all 1,000 ideas of the separate
  list used by wave 1, each annotated with its branch status.
- `docs/feature-lists/world-sim-1312.md` — all 1,312 ideas from `WORLD_SIM.md`
  Part 8, each annotated with its branch status.
- `WORLD_SIM.md` — the user's consolidated 19 Dec 2026 document, now copied
  into the repo root.
- `IDEAS.md` and `GOD-IDEAS.md` — the base game's 1,000 and 1,150 ideas with
  `✅` on every implemented item (253/1,000 and 191/1,150 checked on
  2026-12-18).
- `docs/CLAUDE-2026-12-19.md` — the user's newer CLAUDE draft, copied here;
  `CLAUDE.md` itself is unchanged and remains the current rule file.

## Where the work stopped

No background jobs are running.

The last code session resumed the 50-agent feature wave after most subagents
failed with provider balance errors. It finished, fixed and committed:

- 4 core features (idea 0094 volcanic winters, 0381 tech secrets, 0582
  illegitimate heirs, 0809 orbital solar farms) plus supporting event-wording
  guards.
- 10 standalone web feature modules with pure helpers/tests.
- Recovery of the failed agents' partial work: fixed a broken `learning.rs`
  edit, completed the partial `dynasty.rs` illegitimacy implementation,
  reverted an empty `people.rs` edit, and fixed several broken tests from web
  agents that errored mid-write.

The branch was then pushed to GitHub. This docs pass added the complete
feature status index and annotated copies of both external idea lists, plus
the consolidated `WORLD_SIM.md`, the newer CLAUDE draft, `AGENT-REPORT.md`
and `AGENT-JOB.md`. No game code changed in this docs pass.

## Important: which list uses which ids

The same number means different things in different lists. Always name the
list when discussing an idea.

- **Separate 1,000 list** (`docs/feature-lists/1000-game-ideas.md`, copied
  from `/tmp/opencode/1000-game-ideas.md`): ids 1-1000. Wave 1, the locust
  commit, and the furthest-age/chronicle-export/screenshot commits use these
  ids. Example: `770` = Locust plagues.
- **`WORLD_SIM.md` 1,312 list** (`docs/feature-lists/world-sim-1312.md`):
  four-digit ids `0001`-`1312`. Wave 2, the latest core work, the 10 web
  modules and the failed-wave remaining list use these ids. Example: `0770`
  = Recovery arc after a dark age; `0790` = Disaster sounds; `0914` = Undo
  for UI actions only; `0917` = Region detail layer at 8x zoom; `0946` =
  Status icons; `0947` = Consistent number formatting.
- **`IDEAS.md`** is the base game's own 1,000-idea list, with a different
  numbering again. `GOD-IDEAS.md` holds ideas 1001-2150.

This collision was undocumented in the first handover; `docs/feature-status.md`
now lists the colliding ids explicitly.

## Commits on `agent/daily-life`

Newest first:

- `f2bad7d` Add handover notes for the current branch
- `503928c` Use is_multiple_of for the event text clamp check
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

A docs commit follows `f2bad7d` with `docs/feature-status.md`, the annotated
lists, `WORLD_SIM.md`, the CLAUDE draft and the tracked agent reports.

## Implemented on this branch

### Separate 1,000 list: 17 done, 1 partial

| Id | Feature | Commit / files |
| --- | --- | --- |
| 208 | Aqueducts | `7208e4a`; `core/src/works.rs`, `core/tests/works_aqueducts.rs` |
| 297 | Food taboos | `7208e4a`; `core/src/faith.rs`, `core/tests/faith_taboos.rs` |
| 299 | Cuisine fusion along routes | `7208e4a`; `core/src/folk.rs`, `core/tests/folk_cuisine.rs` |
| 322 | Clocks discovery | `7208e4a`; `core/src/learning.rs`, `core/tests/learning_clocks.rs` |
| 392 | Container shipping | `7208e4a`; `core/src/routes.rs`, `core/tests/routes_containers.rs` |
| 413 | Cargo insurance | `7208e4a`; `core/src/economy.rs`, `core/tests/economy_insurance.rs` |
| 495 | Regents for child rulers | `7208e4a`; `core/src/dynasty.rs`, `core/tests/dynasty_regents.rs` |
| 497 | Secret police | `7208e4a`; `core/src/politics.rs`, `core/tests/politics_secret_police.rs` |
| 514 | Diplomatic immunity incidents | `7208e4a`; `core/src/envoys.rs`, `core/tests/envoys_immunity.rs` |
| 542 | Double agents | `7208e4a`; `core/src/campaigns.rs`, `core/tests/campaigns_double_agents.rs` |
| 734 | Guild resistance | `7208e4a`; `core/src/unrest.rs`, `core/tests/unrest_guilds.rs` |
| 770 | Locust swarms | `2df2ecc`; `core/src/disasters.rs`, `core/tests/disasters.rs` |
| 772 | Cattle plagues | `7208e4a`; `core/src/disasters.rs`, `core/tests/disasters_cattle.rs` |
| 790 | Salinization | `7208e4a`; `core/src/landscape.rs`, `core/tests/landscape_salt.rs` |
| 914 | Faith panel with branches | `7208e4a`; `web/src/features/faith.ts/.css`, `index.ts`, `civ-panel.ts`, `web/tests/faith-panel.test.ts`, `web/e2e/faith.spec.ts` |
| 946 | Chronicle export as text | `c4f9b33`; `web/src/ui/chronicle-export.ts`, `chronicle.ts`, `main.ts`, tests and e2e |
| 947 | Screenshot mode | `c4f9b33`; `web/src/main.ts`, `style.css`, `e2e/map-modes.spec.ts` |
| 917 | Technology graph — **partial** | `c46d7b7` added a furthest-age line to `graphs.ts`, not a full per-civ technology graph |

### `WORLD_SIM.md` 1,312 list: 19 core done, 10 web modules only

Core core (19): `0053`, `0092`, `0094`, `0121`, `0300`, `0381`, `0435`,
`0456`, `0582`, `0596`, `0688`, `0712`, `0720`, `0785`, `0803`, `0806`,
`0809`, `0827`, `0862`.

- Wave 2 (`6579539`): `0053` straits and isthmuses named, `0092` little ice
  ages, `0121` regional good years, `0300` famine memory, `0435` epic poems,
  `0456` name pronounceability filter, `0596` famous last words, `0688`
  non-aggression pacts, `0712` coalition breakup, `0720` border friction,
  `0785` successor state names, `0803` lost colonies, `0806` asteroid mining,
  `0827` chronicle echoes, `0862` bring-rain god act.
- Latest (`26f5781`): `0094` volcanic winters, `0381` tech secrets, `0582`
  illegitimate heirs, `0809` orbital solar farms.

Web modules (`b2751e0`, **not wired into any panel yet**):

| Id | Module in `web/src/features/` | Test |
| --- | --- | --- |
| 0841 | `chronicle-markdown.ts` | `chronicle-markdown.test.ts` |
| 0890 | `compare-civs.ts` | none yet |
| 0899 | `event-heatmaps.ts` | none yet |
| 0464 | `language-tree.ts` | `language-tree.test.ts` |
| 0467 | `proverbs.ts` | `proverbs.test.ts` |
| 1156 | `seed-share.ts` | `seed-share.test.ts` |
| 0918 | `stats-csv.ts` | `stats-csv.test.ts` |
| 1312 | `story-cards.ts` | `story-cards.test.ts` |
| 1256 | `accessibility-settings.ts` | `accessibility-settings.test.ts` |
| 0912 | `watch-notes.ts` | `watch-notes.test.ts` |

Supporting fixes in `26f5781`:

- `core/src/history.rs`: central 120-character clamp for event text when very
  long realm or town names push a line past the limit.
- `core/src/routes.rs`, `core/src/blocs.rs`, `core/src/warfare.rs`: guarded
  long-name variants for route cuts, war-end treaties and war lines.

### Daily-life work (no idea id)

Commits `0d48c87` and `2e0f864`; full report in `AGENT-REPORT.md`. Fixed the
life-history length at world start and at the 61-entry cap, stale staple
when no crop fits, release-build length guard for custom reports, and removed
page-invented claims about schooling, child work, hours, bondage aftermath,
retirement and crops. Narrow-window CSS and the Playwright selector were
also fixed.

## Verified already present before this work

### Separate 1,000 list (4)

`8` fossil-water oases (`core/src/landscape.rs`), `11` fallow/crop rotation
(`core/src/livelihood.rs`), `100` climate graph (`web/src/features/graphs.ts`),
`814` ambiguous radio signal (`core/src/space.rs`).

### `WORLD_SIM.md` 1,312 list (13)

`0044` volcanic island chains (`plates.rs`), `0127` forest shrink/regrowth
(`livelihood.rs`), `0153` fishery collapse (`livelihood.rs`), `0440` cultural
golden ages (`genius.rs`, `works.rs`), `0492` myths (`memory.rs`), `0528`
ruler assassinations (`dynasty.rs`; also ruler idea 408 in `IDEAS.md`), `0633`
random war targets (`war.rs`), `0636` chariots before cavalry (`warfare.rs`),
`0709` hostage diplomacy (`envoys.rs`), `0726` nomad confederations
(`nomads.rs`), `0735` transhumance (`nomads.rs`), `0755` virgin-soil epidemics
(`voyages.rs`, `livelihood.rs`), `0831` kingdom lifespan (`unrest.rs`, `war.rs`,
`warfare.rs`, web facts/e2e).

## Known remaining from the failed 50-agent wave (28)

`WORLD_SIM.md` 1,312 ids. The 50 assigned tasks account for all 50: 4 core
done + 10 web modules done + 8 already present + 28 remaining.

Core (20):

- `0704` Independence guarantees — `core/src/diplomacy.rs`
- `0321` Coin debasement — `core/src/economy.rs`
- `0479` Holy cities — `core/src/faith.rs`
- `0733` Forced deportations — `core/src/folk.rs`
- `0063` River names — `core/src/names.rs`
- `0525` Rebels join a neighbor — `core/src/realms.rs`
- `0229` Bridges at crossings — `core/src/works.rs`
- `0061` Map quality score — `core/src/worldgen.rs`
- `0499` Religious festivals — `core/src/customs.rs`
- `0714` Alliance webs — `core/src/blocs.rs`
- `0331` Economic golden ages — `core/src/effects.rs`
- `0613` Genealogy export — `core/src/records.rs`
- `0072` Ocean currents — `core/src/plates.rs`
- `0705` Rival pairs — `core/src/minds.rs`
- `0574` Great generals — `core/src/people.rs`
- `0188` Famine severity scaling — `core/src/livelihood.rs`
- `0289` Road tolls — `core/src/routes.rs`
- `0804` Forgotten land — `core/src/voyages.rs`
- `0721` Ultimatums before war — `core/src/war.rs`
- `0642` Levies vs standing armies — `core/src/warfare.rs`

Web (8):

- `0842` Hall of fame
- `0889` Region hover card
- `0940` Nested tooltips / glossary terms
- `0845` Obituaries for civs
- `0928` Region timeline strip
- `0572` Dynasty tree view
- `0832` Century chapter summaries (partly covered by `story-cards.ts`)
- `0941` Glossary

## Not individually audited

The idea sources are much larger than the waves. `docs/feature-status.md`
tracks the exact untriaged counts and places:

- Separate 1,000 list: 978 untriaged (plus 17 done, 1 partial, 4 present).
- 1,312 list: 1,242 untriaged (plus 19 core done, 10 modules, 13 present,
  28 known remaining).
- Base game: `IDEAS.md` has per-item ticks (253/1,000); `GOD-IDEAS.md` has
  per-item ticks (191/1,150). Do not assume unticked here means unimplemented
  in the base game: only `IDEAS.md`/`GOD-IDEAS.md` marks are base-game checks.

## Verification status

Run in the last code session:

- `cargo fmt --manifest-path core/Cargo.toml --check`: clean.
- `CARGO_BUILD_JOBS=4 cargo clippy --manifest-path core/Cargo.toml --all-targets`:
  clean.
- `cd web && npx tsc --noEmit`: clean.
- `cd web && npx vitest run`: 385 passed, 1 failed. The only failure is the
  expected stale snapshot `tests/core.test.ts > WebAssembly gives the same
  golden run as native Rust`.
- `CARGO_BUILD_JOBS=4 cargo test --manifest-path core/Cargo.toml --test space_solar_power`:
  2 passed.

Not run:

- Full `cargo test` / `--release --no-fail-fast`. Expected failures are
  `golden_run_matches` (`core/tests/golden.rs`) and `golden_long_run_matches`
  (`core/tests/history.rs`) because history changed. Never update
  `core/tests/golden/` outside an approved golden update.
- Full Playwright suite. Earlier wave 1 targeted runs passed 7/7; `city-life.spec.ts`
  line 40 now uses `.first()`.
- `cargo run --release --example batch -- 10 1` health check after the latest
  features.

This docs pass changed only markdown/docs files and did not rerun tests.

## Notes for the next agent

- Wire the ten standalone web modules into `features/index.ts` / panels, or
  leave the existing modules alone if a separate diff agent is handling that.
- Keep features isolated (do not cross-import other feature folders; shared
  helpers live in `web/src/ui/` or `web/src/sprites/`).
- Follow `docs/art-direction.md` palette/type; never invent simulation state.
- The expected failing tests are the stale golden snapshot tests only.
- `AGENT-REPORT.md` and `AGENT-JOB.md` are now tracked in Git as well as being
  present in the working tree (they were previously listed in `.git/info/exclude`).
- The token used for the push was not saved to disk or Git config; it was
  pasted in chat, so the user was advised to rotate/revoke it.

## Push status

Set up and pushed on 2026-12-19:

- `github` remote: `https://github.com/kalinizer/worldsim.git`
- Repo is public.
- Initial push put `main` and `agent/daily-life` at `f2bad7d`.
- The following docs commit with this updated handover and the feature lists
  is pushed to both branches. Push command (requires auth):

```bash
git push github HEAD:refs/heads/main HEAD:refs/heads/agent/daily-life
```
