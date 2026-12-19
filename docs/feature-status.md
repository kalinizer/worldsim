# Feature status

Branch: `agent/daily-life`. Updated 2026-12-19.

This is the complete status index for the feature lists used on this branch.
Every idea is listed in one of these files:

| List | Ideas | File | Status marks |
| --- | --- | --- | --- |
| Base-game ideas | 1,000 | `IDEAS.md` | `✅` on implemented ideas; 253 of 1,000 ticked on 2026-12-18 |
| God-mode ideas | 1,150 | `GOD-IDEAS.md` | `✅` on implemented ideas; 191 of 1,150 ticked on 2026-12-18 |
| Separate 1,000-idea list | 1,000 | `docs/feature-lists/1000-game-ideas.md` | `[x]` done here, `[~]` partial, `[p]` verified present, `[?]` not audited |
| World-sim list | 1,312 | `docs/feature-lists/world-sim-1312.md` | `[x]` done here, `[m]` module only, `[p]` verified present, `[ ]` known remaining, `[?]` not audited |

The source copies are in `docs/feature-lists/*.source.md`, and the full
consolidated document is now `WORLD_SIM.md` at the repo root. The user's newer
CLAUDE draft is copied to `docs/CLAUDE-2026-12-19.md`; the repo's `CLAUDE.md`
is unchanged and still the current rule file until the orchestrator replaces it.

## Do not mix up the numbers

The same numbers mean different things in different lists:

| Number | Separate 1,000 list | `WORLD_SIM.md` 1,312 list |
| --- | --- | --- |
| 770 | Locust plagues (done) | 0770 Recovery arc after a dark age |
| 790 | Salinization (done) | 0790 Disaster sounds |
| 914 | Faith panel (done) | 0914 Undo for UI actions only |
| 917 | Technology graph (partial) | 0917 Region detail layer at 8x zoom |
| 946 | Export chronicle as text (done) | 0946 Status icons for war, plague, famine, golden age |
| 947 | Screenshot mode (done) | 0947 Consistent number formatting |

Wave 1 and the web/UI commits use the separate 1,000 list's ids. Wave 2, the
latest core work, the standalone web modules and the failed-wave remaining
list use four-digit `WORLD_SIM.md` ids.

## Implemented on this branch: separate 1,000 list

17 ideas are committed and 1 is partial.

| Id | Idea | Evidence |
| --- | --- | --- |
| 208 | Aqueducts | `core/src/works.rs` (reuses `MONUMENT` with named aqueduct works), `core/tests/works_aqueducts.rs` |
| 297 | Food taboos and religious rules | `core/src/faith.rs`, `core/tests/faith_taboos.rs` |
| 299 | Cuisine fusing along trade routes | `core/src/folk.rs`, `core/tests/folk_cuisine.rs` |
| 322 | Clocks and the ordering of the day | `core/src/learning.rs`, `core/tests/learning_clocks.rs` |
| 392 | Container shipping | `core/src/routes.rs`, `core/tests/routes_containers.rs` |
| 413 | Insurance for ships and cargo | `core/src/economy.rs`, `core/tests/economy_insurance.rs` |
| 495 | Regents for child rulers | `core/src/dynasty.rs`, `core/tests/dynasty_regents.rs` |
| 497 | Secret police | `core/src/politics.rs`, `core/tests/politics_secret_police.rs` |
| 514 | Diplomatic immunity, respected and violated | `core/src/envoys.rs`, `core/tests/envoys_immunity.rs` |
| 542 | Double agents who change sides | `core/src/campaigns.rs`, `core/tests/campaigns_double_agents.rs` |
| 734 | Guild resistance to new machines | `core/src/unrest.rs`, `core/tests/unrest_guilds.rs` |
| 770 | Locust plagues | `core/src/disasters.rs`, `core/tests/disasters.rs` (commit `2df2ecc`) |
| 772 | Cattle plagues | `core/src/disasters.rs`, `core/tests/disasters_cattle.rs` |
| 790 | Salinization of irrigated fields | `core/src/landscape.rs`, `core/tests/landscape_salt.rs` |
| 914 | A faith panel with its branches | `web/src/features/faith.ts` + `.css`, `web/src/features/index.ts`, `web/src/ui/civ-panel.ts`, `web/tests/faith-panel.test.ts`, `web/e2e/faith.spec.ts` |
| 946 | Export the chronicle as text | `web/src/ui/chronicle-export.ts`, `web/src/ui/chronicle.ts`, `web/src/main.ts`, `web/tests/chronicle-export.test.ts`, `web/e2e/chronicle-export.spec.ts` (commit `c4f9b33`) |
| 947 | Screenshot mode hiding the UI | `web/src/main.ts`, `web/src/style.css`, `web/e2e/map-modes.spec.ts` (commit `c4f9b33`) |
| 917 | Technology graph (partial) | Commit `c46d7b7` added a furthest-age line to `web/src/features/graphs.ts`, not a full per-civ technology graph; marked `[~]` |

Wave 1 commit: `7208e4a`. Locust commit: `2df2ecc`. UI commits: `c46d7b7`
and `c4f9b33`.

### Verified already present from the separate 1,000 list

| Id | Idea | Code |
| --- | --- | --- |
| 8 | Oases fed by fossil water | `core/src/landscape.rs` (`find_oases` / `dry_oases`) |
| 11 | Soil exhaustion recovered by fallow / crop rotation | `core/src/livelihood.rs` |
| 100 | Long-run climate graph | `web/src/features/graphs.ts` temperature chart |
| 814 | Ambiguous radio signal | `core/src/space.rs` `happen_firsts` bit 4 |

## Implemented on this branch: `WORLD_SIM.md` 1,312 list

19 core ideas are implemented. 10 web ideas exist as standalone modules with
pure helpers; they are **not wired** into `features/index.ts`, panels or
`main.ts` yet.

### Core

| Id | Idea | Evidence |
| --- | --- | --- |
| 0053 | Straits and isthmuses named | `core/src/worldgen.rs`, `core/tests/worldgen_names.rs` |
| 0092 | Little ice ages | `core/src/climate.rs`, `core/tests/climate_cold_spell.rs` |
| 0094 | Volcanic winters after great eruptions | `core/src/climate.rs` |
| 0121 | Regional good-years streak | `core/src/effects.rs`, `core/tests/effects_good_years.rs` |
| 0300 | Famine memory in customs | `core/src/customs.rs`, `core/tests/customs_famine_memory.rs` |
| 0381 | Later discoveries kept as state secrets | `core/src/learning.rs` |
| 0435 | Epic poems | `core/src/genius.rs`, `core/tests/genius_epics.rs` |
| 0456 | Pronounceability filter for names | `core/src/names.rs`, `core/tests/names_filter.rs` |
| 0582 | Illegitimate heirs: inherit after legitimate kin, raise dispute odds, court event | `core/src/dynasty.rs` |
| 0596 | Famous last words | `core/src/people.rs`, `core/tests/people_last_words.rs` |
| 0688 | Non-aggression pacts | `core/src/diplomacy.rs`, `core/tests/diplomacy_nap.rs` |
| 0712 | Coalition breakup when threat fades | `core/src/blocs.rs`, `core/tests/blocs_coalition_fade.rs` |
| 0720 | Border friction score | `core/src/minds.rs`, `core/tests/minds_friction.rs` |
| 0785 | Successor state names | `core/src/realms.rs`, `core/tests/realms_successors.rs` |
| 0803 | Lost colonies found again | `core/src/voyages.rs`, `core/tests/voyages_lost_colony.rs` |
| 0806 | Asteroid mining | `core/src/space.rs`, `core/tests/space_asteroids.rs` |
| 0809 | Orbital solar farms beam power home | `core/src/space.rs`, `core/tests/space_solar_power.rs` |
| 0827 | Chronicle echoes | `core/src/memory.rs`, `core/tests/memory_echoes.rs` |
| 0862 | Bring-rain god act | `core/src/gods/acts.rs`, `core/tests/gods_rain.rs` |

Wave 2 commit: `6579539`. Latest core commit: `26f5781`. Commit `26f5781`
also adds the 120-character event text clamp (`core/src/history.rs`) and
length-safe wordings in `routes.rs`, `blocs.rs` and `warfare.rs`.

### Web modules only (not wired)

| Id | Module in `web/src/features/` | Test in `web/tests/` |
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

Commit: `b2751e0`.

### Verified already present from the 1,312 list

13 ideas: 8 found during the failed wave and 5 found earlier.

| Id | Idea | Code |
| --- | --- | --- |
| 0044 | Volcanic island chains along hotspots | `core/src/plates.rs` |
| 0127 | Forests shrink as settlements grow and regrow when abandoned | `core/src/livelihood.rs` per-region `wood` |
| 0153 | Fisheries collapse from overfishing | `core/src/livelihood.rs` |
| 0440 | Cultural golden ages raise art and wonder output | `core/src/genius.rs`, `core/src/works.rs` |
| 0492 | Myths grow from real events and change in retelling | `core/src/memory.rs` (`Myth`, `legend` / `retell`) |
| 0528 | Assassinations of rulers | `core/src/dynasty.rs` (`Cause::Murder`, mourn events, palace guard; also tracked as ruler idea 408 in `IDEAS.md`) |
| 0633 | Random-ish war targets | `core/src/war.rs` |
| 0636 | Chariot age before cavalry | `core/src/warfare.rs` |
| 0709 | Hostage diplomacy | `core/src/envoys.rs` (`Hostage`, release, warmth and war-odds effects) |
| 0726 | Nomad confederations that rise and fall with a leader | `core/src/nomads.rs` |
| 0735 | Pastoral transhumance | `core/src/nomads.rs` |
| 0755 | Virgin-soil epidemics on contact | `core/src/voyages.rs`, `core/src/livelihood.rs` |
| 0831 | Kingdom lifespan stated when a kingdom falls | `core/src/unrest.rs`, `core/src/war.rs`, `core/src/warfare.rs`, web facts and e2e |

## Known remaining from the failed 50-agent wave

The wave had 50 assigned ideas: 4 core done, 10 web modules done, 8 verified
already present, and these 28 left. Status `[ ]` in
`docs/feature-lists/world-sim-1312.md`.

### Core (20)

| Id | Idea | Intended file |
| --- | --- | --- |
| 0704 | Independence guarantees | `core/src/diplomacy.rs` |
| 0321 | Coin debasement causing inflation | `core/src/economy.rs` |
| 0479 | Holy cities and pilgrimage sites | `core/src/faith.rs` |
| 0733 | Forced deportations | `core/src/folk.rs` |
| 0063 | River names from the culture at the source | `core/src/names.rs` |
| 0525 | Rebel regions join a neighbor | `core/src/realms.rs` |
| 0229 | Bridges where roads cross rivers | `core/src/works.rs` |
| 0061 | Map quality score after generation | `core/src/worldgen.rs` |
| 0499 | Religious calendars and festivals | `core/src/customs.rs` |
| 0714 | Alliance webs drag small wars into big ones | `core/src/blocs.rs` |
| 0331 | Economic golden ages from peace and trade | `core/src/effects.rs` |
| 0613 | Genealogy export as text | `core/src/records.rs` |
| 0072 | Ocean currents carry ships and warm coasts | `core/src/plates.rs` |
| 0705 | Rival pairs that flare up repeatedly | `core/src/minds.rs` |
| 0574 | Great generals as named characters | `core/src/people.rs` |
| 0188 | Famine deaths scaled by population over capacity | `core/src/livelihood.rs` |
| 0289 | Road tolls and border posts | `core/src/routes.rs` |
| 0804 | Rediscovery of a forgotten land | `core/src/voyages.rs` |
| 0721 | Ultimatums before war | `core/src/war.rs` |
| 0642 | Levy armies vs standing armies | `core/src/warfare.rs` |

### Web / UI (8)

| Id | Idea |
| --- | --- |
| 0842 | Hall of fame: biggest realms, longest dynasties, bloodiest wars |
| 0889 | Region hover card: owner, culture, faith, population |
| 0940 | Nested tooltips / glossary terms |
| 0845 | Obituaries for civs: born, peak, fall, cause, heirs |
| 0928 | Region time-lapse strip of owners over time |
| 0572 | Dynasty tree view |
| 0832 | Century chapter summaries (partly covered by `story-cards.ts`) |
| 0941 | Glossary of terms |

## Daily-life work (no idea id)

Commits `0d48c87` and `2e0f864`:

- `core/src/history.rs`: `History::new` calls `keep_customs`; `keep_customs`
  shifts and pads records at the cap; `life_of` keeps life history the same
  length as population history; `life_facts` returns no staple when no crop
  fits; `report_custom` cycles safe wordings and skips long or malformed ones.
- `web/src/features/city-life*.ts`: removed page-invented schooling, child
  work, hours, bondage aftermath, retirement and crop claims; everything shown
  now comes from `CivDetail.life`; fixed cache key, year overshoot, sparkline
  and narrow-window CSS.
- More detail is in `AGENT-REPORT.md` (now tracked in this repo) and
  `AGENT-JOB.md`.

## Base-game status

The base game's per-item marks are in `IDEAS.md` and `GOD-IDEAS.md`. Counts by
section as of the 2026-12-18 check:

### `IDEAS.md` (253 of 1,000 ticked)

| Section | Ticked | Section | Ticked |
| --- | --- | --- | --- |
| Wars you can see | 0/25 | Ships and the sea at war | 9/25 |
| How wars are fought | 25/25 | Story mode and camera | 8/25 |
| End-of-world recap | 18/25 | What-if and time travel | 1/25 |
| Space | 4/25 | Weather and sky | 3/25 |
| Seasons and nature | 7/25 | Land and geography | 16/25 |
| World creation | 2/25 | Cities up close | 7/25 |
| Buildings | 4/25 | Wonders and monuments | 5/25 |
| People and daily life | 0/25 | Families and dynasties | 3/25 |
| Rulers | 5/25 | Great people | 5/25 |
| Politics at home | 5/25 | Diplomacy | 24/25 |
| Colonies and empires | 4/25 | Economy and trade | 3/25 |
| Resources and energy | 13/25 | Farming and food | 14/25 |
| Science and inventions | 11/25 | Health and disease | 15/25 |
| Religion and belief | 3/25 | Language | 4/25 |
| Art and culture | 2/25 | Myths and legends | 2/25 |
| Ruins and archaeology | 2/25 | Disasters | 4/25 |
| Modern and information age | 6/25 | Fantasy mode | 1/25 |
| God powers | 8/25 | Sound and music | 0/25 |
| Map modes and looks | 1/25 | Panels and charts | 4/25 |
| Saving, sharing and settings | 5/25 | Secrets and fun | 0/25 |

### `GOD-IDEAS.md` (191 of 1,150 ticked)

| Section | Ticked | Section | Ticked |
| --- | --- | --- | --- |
| Choosing your people | 6/25 | What kind of god you are | 4/25 |
| Favor and belief | 10/25 | Dreams and visions | 5/25 |
| Signs and omens | 6/25 | Commandments | 25/25 |
| How commandments change | 12/25 | Teaching and gifts | 3/25 |
| Blessings | 2/25 | Curses and wrath | 4/25 |
| Chosen ones | 7/25 | Prophets and priests | 0/25 |
| Holy places | 1/25 | Rival gods | 11/25 |
| Talking with other gods | 6/25 | Skipping time | 6/25 |
| Coming back | 6/25 | Cause and effect | 2/25 |
| Going back | 3/25 | A mortal life | 6/25 |
| Ideas from the Underworld in Alicization | 4/25 | Trials of the tower | 0/25 |
| Minds of mortals | 3/25 | Stories people tell | 5/25 |
| Heresies and doubts | 1/25 | War and gods | 4/25 |
| Nature and land | 0/25 | Founding and cities | 2/25 |
| Trade and wealth | 0/25 | Families you watch | 5/25 |
| The people's character | 2/25 | Ages of belief | 1/25 |
| The other peoples | 1/25 | Knowledge and science | 0/25 |
| Arts for and about you | 0/25 | Small kindnesses | 12/25 |
| Hard choices | 0/25 | Disasters you can see coming | 2/25 |
| Endings | 5/25 | Playing with friends | 1/25 |
| How it looks | 2/25 | Controls and comfort | 6/25 |
| Surprises | 0/25 | Rules and balance | 8/25 |
| Reading the future | 1/25 | One-line games inside the game | 1/25 |

## What is not individually audited

Everything marked `[?]` in the two annotated lists is still a feature idea
without a branch-level check:

- Separate 1,000 list: **978** untriaged (plus 4 verified present, 17 done,
  1 partial). The failed wave's triage called parts of this list "already
  present", especially late UI and space ideas, but it did not record a
  per-item audit.
- `WORLD_SIM.md` 1,312 list: **1,242** untriaged (plus 19 core done, 10 module
  only, 13 verified present, 28 known remaining). The source's 245 `docs`
  rows overlap existing docs and may already be in the base game; they are not
  marked done here without a code check.

This is the complete list of what was implemented and what is known left; the
remaining items are still ideas, not claimed done.
