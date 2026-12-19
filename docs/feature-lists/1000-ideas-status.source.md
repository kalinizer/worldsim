# 1000 ideas: working status

Implemented and committed (or staged in the current swarm commit) on agent/daily-life:
- 208 Aqueducts - core/src/works.rs (reuses MONUMENT site kind with named aqueduct works) + core/tests/works_aqueducts.rs
- 297 Food taboos - core/src/faith.rs + core/tests/faith_taboos.rs
- 299 Cuisine fusion along routes - core/src/folk.rs + core/tests/folk_cuisine.rs
- 322 Clocks discovery - core/src/learning.rs + core/tests/learning_clocks.rs
- 392 Container shipping - core/src/routes.rs + core/tests/routes_containers.rs
- 413 Cargo insurance - core/src/economy.rs + core/tests/economy_insurance.rs
- 495 Regents for child rulers - core/src/dynasty.rs + core/tests/dynasty_regents.rs
- 497 Secret police - core/src/politics.rs + core/tests/politics_secret_police.rs
- 514 Diplomatic immunity incidents - core/src/envoys.rs + core/tests/envoys_immunity.rs
- 542 Double agents - core/src/campaigns.rs + core/tests/campaigns_double_agents.rs
- 734 Guild resistance - core/src/unrest.rs + core/tests/unrest_guilds.rs
- 770 Locust swarms - core/src/disasters.rs + core/tests/disasters.rs (commit 2df2ecc)
- 772 Cattle plagues - core/src/disasters.rs + core/tests/disasters_cattle.rs
- 790 Salinization - core/src/landscape.rs + core/tests/landscape_salt.rs
- 914 Faith panel with branches - web/src/features/faith.ts/css, index.ts, ui/civ-panel.ts, web/tests/faith-panel.test.ts, web/e2e/faith.spec.ts
- 917 Furthest-age graph - web/src/features/graphs.ts (commit c46d7b7)
- 946 Chronicle export as text - web/src/ui/chronicle-export.ts (commit c4f9b33)
- 947 Screenshot mode - U or camera button (commit c4f9b33)

Verified ALREADY present before coding:
- 8 Fossil-water oases: core/src/landscape.rs find_oases/dry_oases
- 11 Fallow/rotation: core/src/livelihood.rs crop rotation event
- 100 Climate graph: web/src/features/graphs.ts temperature chart
- 814 Ambiguous radio signal: core/src/space.rs happen_firsts bit 4

Triage summary (subagent reports, NOT verified one by one):
- 1-250: most FITS, some ALREADY, several NEW-SYSTEM, 1 CONFLICT (wildlife).
- 251-500: many ALREADY, no CONFLICT.
- 501-750: about 76 ALREADY, about 166 FITS, 1 CONFLICT (terraforming), some VAGUE.
- 751-1000: disasters and space mostly ALREADY; space future has NEW-SYSTEM and CONFLICT (colony rebellions, terraforming); UI mostly ALREADY; stories mostly FITS.

Rule for every wave: verify a FITS by grep/read before coding it. Many "small jobs" are already done.

## World-sim (1312 list) second wave (uncommitted until tests pass)
Implemented in core:
- 0053 Straits and isthmuses named (worldgen.rs)
- 0092 Little ice ages (climate.rs)
- 0121 Regional good-years streak (effects.rs)
- 0300 Famine memory in customs (customs.rs)
- 0435 Epic poems (genius.rs)
- 0456 Pronounceability filter names (names.rs)
- 0596 Famous last words (people.rs)
- 0688 Non-aggression pacts (diplomacy.rs)
- 0712 Coalition breakup when threat fades (blocs.rs)
- 0720 Border friction score (minds.rs)
- 0785 Successor state names (realms.rs)
- 0803 Lost colonies found again (voyages.rs)
- 0806 Asteroid mining (space.rs)
- 0827 Chronicle echoes (memory.rs)
- 0862 Bring rain god act (gods/acts.rs)
Already present confirmed: 0044 volcanic chains (plates.rs), 0153 fishery collapse (livelihood.rs), 0633 random war targets (war.rs), 0636 chariots before cavalry (warfare.rs), 0735 transhumance (nomads.rs).
