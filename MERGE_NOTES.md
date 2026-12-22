# Merge notes: main into claude/world-sim-build (22 Dec 2026)

`origin/main` at `00253e8` (74 commits since `ab9a5d4`) was merged into `claude/world-sim-build`.
Every feature from both sides is kept unless this page says otherwise.

**Untested.** As asked, no tests were run after the merge. What was checked:
`cargo check --all-targets` passes with no errors or warnings, the web source type-checks
(`tsc`, `src/` clean), and the wasm package builds. The golden files are main's and are stale for
the merged history; they need `UPDATE_GOLDEN=1` once the merge is reviewed. 18 type errors remain in
main's new web test files (see the end).

## Where both sides built the same idea

| Idea | Kept | Dropped |
| --- | --- | --- |
| Debased coin and inflation (0321, 0322) | main's (`Books.debase`, rising prices, lost trust, coin memories, `debasement()`) | the build branch's `maybe_debase`, `Books.inflation`, `Books.debased_until` and its test `tests/economy_debasement.rs` (main's test of the same name kept). `inflation_of()` now returns main's `debasement()`, so `CivDetail.inflation` and the civ panel's inflation line still work. |
| Golden ages from peace and trade (0331) | both: main's economic golden ages (economy.rs) and the build branch's faster ripening in genius.rs, with its own why | nothing |
| Faith feast calendars (0499) | both: main's feast calendars in faith/customs, the build branch's story note | nothing |
| Accessibility settings | main's wiring into the page and world settings form, plus the build branch's panels, big cursor, pause on blur and auto speed. Main's control functions (`changeAccessibilitySettings`, `choiceLabel`, labels) were extended to the four new settings. | nothing |
| Seed sharing in the world badge | main's share codes and `visitFor`, plus the build branch's seed of the day, same map new history, settings summary, run estimate and seed words in the title | the build branch's plain `parseSeed` submit (main's `visitFor` reads seeds too) |
| Watch notes | both: main's notes in the story panel, the build branch's notes in the Workshop and the region panel (same storage) | nothing |
| Chronicle export | both: main's Markdown book and file menu, the build branch's one-line copy (`lineText`) and bookmarks | nothing |
| Chapter cards | the build branch's: chapter covers come from the core's story layer (saga.ts), so the popup chapter card in story.ts stays removed | main's popup chapter card and its `cardKind` flag in story.ts (main's chapter pager in the story panel is kept) |
| Map quality (0061) | both: the build branch's one-line `World::quality_line()` (used by `Sim::map_quality`) and main's `World::quality()` report (used by `Sim::quality_report`) | nothing; the build branch's function was renamed to avoid the clash |
| Worker requests | main's `Requests` class with timeouts; the build branch's person ties and region goods now go through it too | the build branch's hand-made request maps |
| Name checks in tests | per word, with roman numerals allowed ("Kesh II") | nothing |
| Economy event ceiling in tests | main's 1,000 | the build branch's 880 |

## API change carried over

Main changed `set_why(cause, why)` to `set_why(id, cause, why)`, which sets the why of one event by
id. About 100 calls from the build branch still used the old two-argument form. They now call
`set_last_why(cause, why)`, which keeps the old behaviour (the newest event). They are worth moving
to `set_why` with the id `log` returns, one file at a time.

## Other merge details

- history.rs: the map-seed split (same map, new history) and the world sliders (`Tuning`) are kept,
  with main's `persons_seen` line; both sides' hash lines are kept.
- dynasty.rs: the build branch's `CourtView`, exile promises and crowned names, and main's reigns.
- people.rs: baby booms and city drains, and main's capacity cache and deportations.
- war.rs: main's ultimatums and puppets, the build branch's named battles, and main's `keep_capitals`.
- worldgen.rs: both tests (map properties over six seeds, river names).
- civ panel: every section from both sides, main's sayings after the people section.
- proverbs: the build branch moved `features/proverbs.ts` to `ui/proverbs.ts`; main's changes went
  into the moved file and main's imports were pointed there.

## Left for the review

18 type errors in main's new web test files, all from the build branch's contract having fields
that are required where main's tests build objects without them (`importance`, `story`, region
`fertility`, `wearinessHistory`, the four new accessibility settings, the civ panel's `lands`
action). Files: accessibility-settings-wired, compare-civs, event-heatmaps, language-tree-wired,
proverbs-wired, stats-csv-wired, story-cards-wired, watch-notes-wired.
