# Report: daily life (branch `agent/daily-life`)

## What failed at the start

- Rust `golden_run_matches` (`core/tests/golden.rs`) and `golden_long_run_matches` (`core/tests/history.rs`) failed with a state-hash mismatch. These are expected while `customs.rs` changes history; the golden files were not touched.
- Vitest: 1 of 312 failed, `tests/core.test.ts > WebAssembly gives the same golden run as native Rust`, on the same state hash at year -2499.
- Playwright: both `e2e/city-life.spec.ts` tests failed at `.life-spark, .life-text` `.last()`: the last match sat inside a closed `<details>` and was hidden.
- Reading the code found more than the tests showed:
  - `lifeHistory` did not keep the contract's "same length as `populationHistory`" at the start of a world or in its first decade, and it froze once both records reached the cap of 61.
  - `life_facts` reported `"wheat"` as the staple when no crop had a positive fit.
  - `report_custom` had no length guard in release builds.
  - The page invented schooling, child work, work hours, bondage aftermath, retirement and crop claims from age or hash instead of `CivDetail.life`.

## What I fixed

Core (`0d48c87`):

- `History::new` now calls `keep_customs` once, so a realm has a life record from the first year.
- `keep_customs` shifts the history by one when the population record is at its cap, pads old values, and clears when there is no record.
- `life_of` keeps its record the same length as the population record, and rounds and clamps values.
- `life_facts` returns an empty staple when no crop scores above zero.
- `report_custom` cycles its wordings and skips any that are too long or malformed; a redundant `banned = NONE` was removed.
- `core/tests/customs.rs` was strengthened: decade check against `START_YEAR`, contract checks at the start, in the first years, after the cap and at the end, stricter text rules, and a plague/famine test.

Page (`2e0f864`):

- Removed page-made claims about schooling, child labour, hours and what followed bondage. They now appear only from `CivDetail.life`, and nothing is shown when it has not answered.
- Crop text uses `life.staple`; where it is empty, the sentence drops the crop instead of naming one.
- Rights and life text are dated by the year the core's answer is for, not by the page clock.
- Ages of witnesses and bystanders are capped by the core's life expectancy; children are called schoolchildren only when the core says most attend.
- Fixed the panel cache signature (settlement, detail and decade), `meetingYear` overshooting the present, the flat-history sparkline (a solid bar), the duplicated sparkline label, and removed dead tables.
- Narrow-window CSS: wrapping, `min-width: 0`, and 44 px controls under 760 px.
- `e2e/city-life.spec.ts`: finer sweep for zoom 1, scoped assertion to the opened "How long people live" section. Screenshots at 1920 and 700 px were taken and inspected: text wraps and controls are usable at both widths. At 700 px the open panel covers most of the map and the right part of the toolbar, as the app's right-hand panel layout does; I did not change that layout.

## What is still broken, and why

- `golden_run_matches` and `golden_long_run_matches` still fail, as expected: customs changes history and the orchestrator updates the golden files.
- Vitest `tests/core.test.ts > WebAssembly gives the same golden run as native Rust` still fails for the same stale golden snapshot. That test and its data are outside the files this job allows me to edit.
- Low-confidence core behaviour I left alone and am flagging: non-major customs events are suppressed for realms under 5 regions; women moving from 1 to 3 rights and slavery becoming serfdom log no event. These may be intended sparseness, but a reader sees some changes without a line in the log.
- `lifeAt` maps a year between decade ticks to the nearest recorded decade. The core records on decade ticks, so a year can be off by at most one decade in the worst case; the page has no tick offset to do better.

## Test numbers

- Cargo: 94 tests listed; 92 pass, 2 fail (`golden_run_matches`, `golden_long_run_matches`, both expected). `cargo clippy --all-targets` and `cargo fmt --check` pass.
- Vitest: 315 tests; 314 pass, 1 fails (`tests/core.test.ts` golden snapshot). `npx tsc --noEmit` passes.
- Playwright: `e2e/city-life.spec.ts` 2/2 pass at 1920x1080 and 700x900 in the normal suite (no dev server, no `window.store`/`window.map`).

## Batch health check (`cargo run --release --example batch -- 10 1`)

All ten seeds end with "ok" except seed 4, which missed the first medieval age. Every target is at least 90%:

| target | seeds meeting it |
| --- | --- |
| crowding | 100.0% |
| dominance | 100.0% |
| ended | 100.0% |
| events | 100.0% |
| first ancient | 100.0% |
| first industrial | 100.0% |
| first information | 100.0% |
| first medieval | 90.0% |
| first modern | 100.0% |
| first sail | 100.0% |
| first space | 100.0% |
| live civs | 100.0% |
| mixed ages | 100.0% |
| still tribal | 100.0% |

## Text check

Chronicles for seeds 42, 7 and 99 (5,500 years) gave 145, 136 and 137 customs events. Longest was 89 characters; none had `**`, double spaces, an em dash, a missing name, or a repeated template within a seed.

## Anything I did not understand

- `Stream::Customs` is 34, after a gap at 33. I did not reuse or renumber anything, since stream numbers are part of determinism.
- The flat life-history sparkline looked like a solid bar, which is a fair drawing of a flat series; I now omit the chart when every value is equal and keep the sentence.
