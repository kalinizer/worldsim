# Civ game ideas for the world sim: what players love, ask for and hate

Compiled 2026-12-18 from player forums, review summaries and design write-ups. It sits beside VISION.md and does not replace it. Where this file and VISION.md disagree, VISION.md and CLAUDE.md win until the orchestrator decides otherwise. Nothing here changes the v1 scope rule: anything marked "Later" waits until M6 is done.

## How to read this

Sources. Reddit itself was blocked for this research (reddit.com refused the fetch). Some Reddit threads were reachable through third-party mirror sites, but I left those out, because a mirror is a way round the block. So the evidence comes from:

CivFanatics forum wishlists and design threads (Civ IV to Civ VII players).
Paradox forum suggestion threads and official dev diaries (CK3, EU4, EU5, Victoria 3, Stellaris, Imperator).
VaporLens, a site that summarizes Steam reviews with AI and counts how often a theme comes up. Treat its counts as rough.
WorldBox's official suggestion board (IdeaBox), where requests are ranked by votes. Its voters are a god-game crowd who like spectacle, so weigh their votes as "what WorldBox fans want", not "what history-sim fans want".
itch.io comments on Ages of Conflict and Worlds: History Simulator, Steam discussions, and design essays (Soren Johnson, Tynan Sylvester, Bret Devereaux's ACOUP, Caves of Qud's history paper).

Every link below is a page one of us opened on 18 Dec 2026. Section 7 lists what couldn't be checked.

Each idea gives:

What: the mechanic in one or two lines.
Asked for: where players praised or requested it, with signal strength (strong = many posters or sources, medium = a real thread, weak = one post).
Zero-player fit: how it works when nobody plays.
VISION.md: covered, partly covered, or new.
Effort and milestone: S (a few small agent jobs), M (a real sub-feature), L (milestone-sized), XL (its own project). Milestone is M0 to M6 from the build plan, or "Later" for after v1.
## 1. What the research says, in one page
The two worst outcomes for a watch-only game are opposites: a frozen world and a world in endless pointless war. Civ VI players complain that AIs never conquer each other (CivFanatics). WorldBox and Ages of Conflict players complain of non-stop war with no peace, and Songs of Syx reviewers of AI kingdoms that never fight. Wars need causes, goals and real endings.
Stagnation after the peak is the top complaint about every "watch the world" game. WorldBox gets boring "after running out of things to do" (VaporLens). "Game becomes boring quickly" is Ages of Conflict's top negative, with 32 mentions (VaporLens). Soren Johnson's name for it is "Eternal China Syndrome": mature states that never change (designer notes).
Players want big states held back from inside, not by arbitrary caps. They want distance, loyalty, succession and cost that rises with size. Flat infamy timers, rubber-band resets (Civ VII ages) and scripted spawns are resented (Paradox forum, CivFanatics).
Splits, civil wars and collapses are wanted again and again in Civ. One poster nailed the only objection: "Everybody wants Civ splitting, nobody wants their Civ to be split" (CivFanatics). In a zero-player game that objection is gone. This is your biggest structural advantage.
Characters and succession are the strongest story engine in the genre. CK3's own design statement says so, and the dynasty sim is its most-praised feature on Steam (dev diary 0, VaporLens).
Watchers need to know why things happened. Victoria 3's economy is praised and called opaque in the same breath (VaporLens). A WorldBox player had to ask the forum why immortal kings "gave up" (Steam). Dwarf Fortress fans call a third-party Legends viewer "like 70% of fun from playing DF" (Steam).
History tools beat game controls for observers. People ask for replay timelapse, a chronicle, how long a kingdom lasted, named wars with outcomes, and pin-and-follow alerts. A CK3 fan tool could not rebuild border timelapses because saves never recorded the history (Paradox forum). Record from tick one.
Late-game slowdown is the most universal complaint across CK3, EU5, Victoria 3, Stellaris, Old World, Millennia and Ara. A Rust core with a cheap yearly tick can make "still fast at year 1000" a selling point.
The "modern era" gap is real. WorldBox's "Modern Update" request (709 votes) is marked "Not planned" (IdeaBox). Your later ages fill a gap nobody else is filling, but only after v1 works.
"Simulate first, narrate second." Pax Historia's AI narration is praised for its reports and criticized as "prompt engineering dressed up as a grand strategy game" because it can't keep things consistent (review). Your deterministic core is the right base.
## 2. My top picks, in order

These are the ideas with the best mix of player demand, fit with a zero-player sim, and low cost. Most slot into milestones you already have instead of adding new ones.

A cause on every event, named wars with outcomes, and lifespans on every fallen kingdom. It is cheap and it fixes the opacity complaint that hurts Victoria 3, Songs of Syx and WorldBox. Two WorldBox requests show the demand: kingdom lifespan in the fall event (689 votes) and war statistics (190 votes). It needs one contract change: add a cause field to the event format. Do that before M5 locks the golden run. M5, S.
Record history from tick one. Store region owner per year plus the event list. At 500 regions, 2-byte ids and 1,000 years, that's about 1 MB uncompressed, and it delta-compresses far smaller. It unlocks replay, timelapse and the "story so far" panel later. The CK3 lesson is that you can't add it afterwards. Recording in M3 (S), viewer in M6 or Later (M).
Wars with goals and real peace terms. Each war needs a reason (border dispute, claim, grudge, famine raid), and a peace with terms: cede regions, become a vassal, pay tribute, white peace. This answers both failure modes from finding 1. "Peace conferences and puppet states" is WorldBox's number 2 request at 3.5K votes; "War goals" has 1.7K. M3 already has border wars, so this shapes them rather than adding a system. M3, M.
Mortal rulers and succession crises, kept light. One ruler per civ with age, two or three traits and an heir. When the ruler dies there's a chance of a weak heir, a disputed claim, or a partition into a civil war. This is Old World's fix for "Eternal China Syndrome" and the most-praised feature of CK3. Do not build a full character sim (see section 5). M4, M.
Strain from inside instead of caps, and collapses shaped by their cause. Loyalty falls with travel distance to the capital and with cultural difference. Each collapse takes the shape of its cause: a treasury collapse fragments into many small states, a lost war gets carved up by the winner, a succession fight splits into two halves, a famine scatters the people. The design comes from the Rhye's and Fall / Dawn of Civilization mods (CivFanatics) and fits the structural-demographic variables already in VISION.md. M4, M.
Each civ only knows about the civs it has met. WorldBox's "fog of war for AI" has 1.9K votes. It makes first contact an event, keeps far-off regions developing their own way, and gives VISION.md's "contact shock" something to work with. A "known civs" set per civ is cheap. M3, S.
Failure leaves something behind: claimants, exiles and reconquest. A fallen kingdom leaves ruins, a claimant line, and a memory of its old core that later states may try to reclaim. Tynan Sylvester's "elastic failure" idea (GDC talk notes) and the CK3 complaint that broken realms "never reform" (Paradox forum) both point here. It connects to your Memory pressure. M4 or M5, M.
Era names from the world's state, and an automatic chapter every century. Dwarf Fortress names ages from what's in the world ("The Age of Two Dragons") and lets them slip backwards (DF wiki). A century chapter would give a few lines on what changed, a map snapshot and the largest realms. That's the format of the much-loved hands-off "history of the world" write-ups on the Paradox forum (thread). Those write-ups are your product, done by hand. M5, S to M.
One contact network that carries tech, faith and plague. Instead of separate systems, each link between regions (trade, migration, war) spreads technology, religion and disease. CivFanatics players asked for trade that carries "Technologies, Peoples, Religious, Civic and Social influences and Plagues" (thread), and EU5 spreads plague through trade. Doing diffusion and plague over contact edges in M4 is cheap. Proper trade routes stay Later. M4 (S) for diffusion and plague, Later (M) for routes.
Knowledge can be lost. When a state collapses or its cities burn, it loses tech levels that neighbors may still hold, and regains them through contact. "Books Should Transfer Tech Knowledge Too" has 88 votes, with a commenter wanting lost libraries to set a culture back (IdeaBox). VISION.md has dark ages under Later. This is a small version that also fights stagnation. M4 or M5, S.

Why these and not the flashier ones: each one makes M3 to M5 more watchable or more readable. The real risk named in VISION.md is "not fun to watch by M4", and every pick above is a tuning or readability tool for that moment.

## 3. The full catalogue, by system
### 3.1 Geography and climate
Climate that follows physics: rain shadows, rivers following drainage, sensible biomes.
Asked for: the long-loved PerfectWorld map script for Civ IV is praised for "the way climates are generated" and its rivers (CivFanatics). Medium.
Zero-player fit: high, since geography is the first cause of everything.
VISION.md: covered (M1, mapgen4 wind model, O'Leary pipeline). M1, already planned.
World settings sliders: landmass count, world age, temperature, sea level.
Asked for: Civ VII players want these, plus less "striped" biomes (CivFanatics). Medium.
Zero-player fit: high. It's the one place a watcher makes choices, before the run starts.
VISION.md: new. It also answers the open question "one continent or islands". M1 to M6, S.
Reject and regenerate bad worlds.
Asked for: Dwarf Fortress does it (DF wiki).
VISION.md: in the research section, not in the milestone checks. M1, S. Add it to the M1 check.
Maps that aren't empty: tribes, nomads and independents hold the frontier.
Asked for: Civ VII has "too much open space" (CivFanatics). "Nomads" has 842 votes on IdeaBox. Medium to strong.
Zero-player fit: high. Steppe nomads are also the military frontier in Turchin's model, already in VISION.md.
VISION.md: partly covered (tribes, military frontiers). New: nomads and herders as their own kind of society. M2 to M3, M.
Resources that run out or appear, and droughts or floods that can empty a city.
Asked for: one detailed CivFanatics post (thread). Weak.
Zero-player fit: good for drought (it's scarcity). Depletion matters more in later ages.
VISION.md: drought is in M4 scarcity, and climate eras and disasters are under Later. M4 for drought (already planned), Later for depletion.
### 3.2 Population and culture
Every region holds a population with a culture and faith, so places can be mixed.
Asked for: EU5's pop system is praised for making it "feel more like a world simulator" (PCGamesN). Civ players ask for ethnic and religious identity per population (CivFanatics). Strong.
Zero-player fit: high. Mixed regions are where revolts, conversions and migrations come from.
VISION.md: partly covered (culture drift, migrations). It doesn't say a region can hold more than one culture. Decide this before M3 fixes the data layout. Use a few culture shares per region, not individual people. M3 to M4, M.
Slow, believable assimilation and conversion.
Asked for: Victoria 3 dev diary 47 gives numbers you can borrow. The base rate is 0.2% a month, nobody assimilates in their homeland, and an oppressive state still takes about 18 years to assimilate half a minority (dev diary). Design reference.
VISION.md: new. Later (once there's a culture share per region), S.
Civs earn traits from their own history.
Asked for: a nation becomes "peaceful" after long peace, "martial" after centuries of war (itch post). The developer said "some of these I can already see working quite well." Weak but well received.
Zero-player fit: very high. Identity grows out of what happened, which is your whole pitch.
VISION.md: new. M4 to M5, S.
Cultures built from parts that can split and blend.
Asked for: CK3 cultures have ethos, heritage, language, aesthetics and traditions, and can diverge or form hybrids (dev diary 79). Players still say "cultures play almost no role" in practice (Paradox forum). The lesson is that a culture needs to change behavior, not just labels.
VISION.md: partly covered (culture drift, Axelrod copying). Later, M.
Keep identity continuous: names and lineages carry on through change.
Asked for: Humankind's culture switching is praised as innovative (49 mentions) and mocked as "a costume party where everyone changes disguises every 15 minutes" (CivFanatics). Civ VII's age changes broke continuity badly enough that Firaxis added a single-civ option (PC Gamer). Strong.
Zero-player fit: critical. The watcher's only attachment is to "this people".
VISION.md: partly covered (old city names linger). This is a rule, not a feature: never swap a civ's identity in one step, and always log why it changed. No cost.
### 3.3 Religion and ideas
Religion as something that happens, not something a ruler builds. It arises, spreads through contact like a contagion, splits into sects, and dies out. States pick a state faith.
Asked for: "religion operating more like a virus, spreading and adapting" (CivFanatics). "Make religions something that emerge from beyond the player's control" (CivFanatics). Medium.
Zero-player fit: perfect, since nobody is in control anyway.
VISION.md: covered as an idea under Later (religions, the SIR-style spread model in research). Later, M.
New faiths born in hard times.
Asked for: a famine, plague or conquest raises the chance of a new cult (CivFanatics). Weak, but cheap and story-rich.
VISION.md: new. Later, S once religion exists.
Schism as a crisis that causes revolts.
Asked for: same "virus" thread. Medium.
VISION.md: partly covered (sects, holy wars). Later, S.
What to avoid: missionary spam and religious "victory". CivFanatics players dislike sending "waves of apostles across the ocean" and prefer Civ IV's shared religions that "shaped alliances and conflicts" (thread).
### 3.4 Economy and trade
A contact network that carries goods, tech, people, faith and plague. See top pick 9.
Asked for: CivFanatics trade thread, medium. EU5 plague through trade, dev diary.
VISION.md: partly covered (catching up through trade, trade routes Later). Diffusion over contact links in M4 (S), proper routes Later (M).
Plague that follows trade and hits crowded cities hardest.
Asked for: EU5 pops dev diary (PCGamesN). Design reference.
VISION.md: plague is in M4. New: tie it to contact links and city size. M4, S.
Markets that form and dissolve, plus production chains.
Asked for: EU5's simulation depth is praised (scanlines). Ara's crafting has 60 positive mentions, but 23 call it work (VaporLens). Victoria 3 is called opaque.
Zero-player fit: low for v1. A watcher can't see a production chain, and it costs a lot of compute. See section 5.
VISION.md: money and trade under Later. Later, L.
Taxes and treasury as the state's health bar.
Asked for: implied by structural-demographic theory and the strain requests. A broke state loses legitimacy.
VISION.md: covered (treasury in the SDT variables). M4, S.
### 3.5 Technology and knowledge
Ideas spread from neighbors, and a tech is cheaper once a contact has it.
Asked for: CivFanatics, weak, because "science-focused Civs are always OP" (wishlist p5).
VISION.md: covered (catching up, map shape matters). M4, already planned.
Knowledge loss and dark ages. See top pick 10. VISION.md: under Later. Pull a small version forward to M4 or M5, S.
Progress in tiers, so the middle and late game get new loops.
Asked for: "Improved gameplay loop via tiered progression" has 169 votes (BugBox). It says WorldBox's loop "has shifted to the early game." Medium.
VISION.md: covered by the age arc. The lesson is that each age needs new causes of change, not just new sprites. Make the M5 check test for that: did something new happen in each age?
Techs with downsides. Gunpowder makes castles obsolete, guilds unsettle nobles, writing creates a scribe elite.
Asked for: a Paradox thread asking that difficulty grow with power (forum). Medium.
Zero-player fit: high. Progress itself destabilizes.
VISION.md: new. Later, S per tech.
Big changes that favor small or new states. Industrialization "is EASIER to perform if you are SMALLER" (CivFanatics).
VISION.md: partly covered (resources decide who industrializes). Later (industrial age).
### 3.6 Politics and succession
Mortal rulers, heirs and succession crises. See top pick 4.
Asked for: CK3 and Old World praise; Civ players ask for it. Strong.
VISION.md: partly covered (royal marriages and great people are under Later; rulers aren't in v1). M4, M.
Succession laws that can partition a realm.
Asked for: CK3's partition rules (dev diary 17). Players argue partition is a "poorly designed blunt instrument" but want real Charlemagne-style breakups (Paradox forum). Medium and split.
Zero-player fit: very high. Nobody loses their kingdom, the watcher just gets a story.
VISION.md: partly covered ("split when too big" in M3). New: splits with a cause, like an heir's share or a rebel duke. M4, S on top of rulers.
Loyalty falls with distance and cultural difference.
Asked for: CivFanatics wants loyalty from "pre-existing Culture, distance in travel time to the Seat of Power" (wishlist p15). Paradox players want large realms to decay (forum). In EU5 control falls with distance and terrain (Tobold). Strong.
VISION.md: covered as "overreach". This gives it a concrete formula: travel cost (from your map) times cultural distance.
M3 to M4, S.
Collapse shaped by its cause. See top pick 5. VISION.md: partly covered. M4, M.
When the capital falls, the state moves its capital instead of vanishing.
Asked for: "with a heavy penalty" (itch post). Developer receptive.
VISION.md: new. M3, S.
Government types that change over time.
Asked for: "Different government types" has 748 votes on IdeaBox. A detailed proposal says civs lack "more reasons to rise, split, collapse, or change over time" (proposal). Strong.
VISION.md: covered under Later, each with its own way to collapse.
For v1, tribe, chiefdom, kingdom and empire can just be the size-and-age stage of a civ (S, M3 to M5). Full types come Later (M).
Broken realms try to reunite. Claimants and "restore the old kingdom" wars. See top pick 7.
VISION.md: new, close to the Memory pressure. M4 to M5, M.
Rebels can join another kingdom or win their own state.
Asked for: "Allow rebel villages to join a different kingdom" has 1.1K votes, "Better rebellions" 1.5K (IdeaBox). Strong.
VISION.md: partly covered (revolutions, under Later). M4, S.
Vassals and factions.
Asked for: 856 votes on IdeaBox, and CK3 is built on vassals.
VISION.md: partly covered (puppets via peace terms in pick 3). Full vassal politics Later, M.
### 3.7 Diplomacy and war
Wars with goals and real peace terms. See top pick 3. Strong. M3, M.
A temperament per civ that stays consistent.
Asked for: "I want the opponent to pursue a goal consistently" (CivFanatics). Victoria 3's AI uses "Boldness (a random-but-predictable trait)" (dev diary 59). Medium.
Zero-player fit: high. Watchers read personality into consistent behavior.
VISION.md: new. M3, S. It can be seeded from the culture and drift with history traits.
Grudges and treaties remembered for generations.
Asked for: Old World carries grudges over to heirs (designer notes).
VISION.md: covered (the Memory pressure). M4, already planned.
Coalitions against a rising power, limited to neighbors who are actually threatened.
Asked for: EU4 is praised as "one of the best interstate anarchy simulators" (ACOUP). But players dislike coalitions that feel "external and arbitrary" and want them to depend on context (Paradox forum). Medium.
VISION.md: partly covered (alliances under Later). M4 or Later, M.
Random war targets over "attack the weakest".
Asked for: the GUARD replication of Turchin found that "attack the weakest neighbour" fits real history worse than random attacks. That's already in VISION.md's research section.
Reminder for M3: don't make the AI too clever.
Armies as abstract strength per front, not units on tiles.
Asked for: Civ players prefer stacks to "one unit per tile" (CivFanatics), and want supply, attrition and seasons. Civ's tile combat is also why its AI fails (thread). Medium.
Zero-player fit: high. Abstract strength is cheap and keeps the AI from looking stupid.
VISION.md: not specified. Decide this in M3. Show armies as 8x8 markers moving between regions. M3, M.
Big named battles as set pieces.
Asked for: Ages of Conflict players want to track "Armies moving and their HP" (itch). Medium.
VISION.md: new. Log the decisive battle of each war by name. M5, S.
### 3.8 Migration, disasters and collapse
Nomad waves from the steppe edge. See 3.1. M2 to M4, M.
Failure that leaves ruins, exiles and claimants. See top pick 7. Ruins are under Later in VISION.md; exiles and claimants are new.
Migration after war or famine, mixing cultures.
Asked for: covered in VISION.md under Later. It becomes cheap once regions hold culture shares (3.2). M4 to Later, M.
Plague, drought and famine as pressures, not scripted disasters.
Asked for: Civ players want disasters and golden or dark ages "triggered by conditions rather than a cycle" (wishlist p5). Medium.
VISION.md: covered (scarcity, plague in M4, golden and dark ages under Later). M4, already planned. Make each one's odds depend on conditions such as crowding, contact and climate.
Rare great crises that grow more likely over time.
Asked for: Stellaris end-game crises, Fallen Empires and the "War in Heaven" are much loved (dev diary 30, dev diary 43). They fall flat when the AI doesn't react (Steam). Strong.
Zero-player fit: mixed. A scripted invader clashes with "history that feels earned". The historical version is emergent: a great plague, a steppe confederation, a climate shock. Their odds rise from conditions, and neighbors must react.
VISION.md: partly covered (disasters, climate eras under Later). Later, M. See section 5.
### 3.9 Chronicle and storytelling
A cause on every event. See top pick 1. M5, S. Needs a contract change.
Named wars with an after-action summary.
Asked for: 190 votes, to give "more life to the nameless wars" (IdeaBox).
VISION.md: new. M5, S.
How long each kingdom lasted.
Asked for: 689 votes, the top UI request (IdeaBox UI tag).
VISION.md: new. M5, S.
A history page per kingdom and ruler.
Asked for: 152 votes, including "how a rebellion developed into a great kingdom" (IdeaBox).
VISION.md: covered (M6, "click a civ or city for its story so far").
Era names from the world's state, plus century chapters. See top pick 8. M5, S to M.
Pick events, then explain them afterwards, using templates that reuse earlier facts.
Asked for: Caves of Qud (paper) and Epitaph (blog). Design reference.
VISION.md: covered for chronicle text. Use it only for flavour text. Real causes should come from the sim (pick 1).
Story arcs from chained odds: each event shifts the odds of the next.
Asked for: CultGame's episodes apply "fixed weight changes of future episode selections" (devlog). Design reference.
Zero-player fit: good. It's the cheap version of a drama director.
VISION.md: new. M4 tuning, S.
A pacing director, RimWorld-storyteller style. Tension, then breathing room, then tension again.
Asked for: RimWorld's Cassandra, Phoebe and Randy (wiki). A CivFanatics request for an AI "game director" that challenges the leader (thread). Pushback in the same thread: "Punisher mechanics are not fun for many players." Medium.
Zero-player fit: mixed. See section 5. Use it only as a tuning tool if M4 is dull, and only to nudge the timing of natural pressures. It should never spawn things.
VISION.md: new. After M4 if needed, M.
One-sided histories and myths that change. VISION.md: covered, Later. No new evidence either way.
Hall of fame instead of a winner: greatest realms, longest dynasties, bloodiest wars.
Asked for: "No victory conditions at all, just Fame from great achievements" (CivFanatics). CK3 players ask for a hall of fame and legacy summary (Paradox forum). Medium.
Zero-player fit: high. It gives a run an ending you can screenshot.
VISION.md: new. M6, S.
### 3.10 Observer UI and tools
Replay timelapse of borders.
Asked for: Civ's end-of-game replay was missed when Civ VI dropped it, and a mod brought it back (PCGamesN). Paradox players ask for it with no one opposed (forum). Ages of Conflict's developer said it would "require too many resources" (itch). Strong.
VISION.md: covered under Later (timeline scrubber). Pick 2 makes it cheap. M6 or Later, M.
Pin a civ or ruler and get alerts about it.
Asked for: a CK3 mod exists for this (forum).
VISION.md: covered under Later (follow camera, event alerts). M6, S.
Map modes: culture, faith, tech level, alliances, occupation, names on the map.
Asked for: Worlds: History Simulator has culture and tech overlays (itch). Ages of Conflict players ask for occupation, names and alliance modes (itch). Medium.
VISION.md: new. M6, S each. Fits the typed-array contract well.
Filterable legends browser. An encyclopedia of civs, rulers, wars and places, cross-linked.
Asked for: Dwarf Fortress Legends and fan viewers, which add war and battle graphs (DF wiki, LegendsViewer-Next). Strong among DF players.
VISION.md: partly covered (click for story). Full browser Later, L. Watch save size: DF's export reaches 1 GB on big worlds (DF wiki).
"Why" panels and clear overviews.
Asked for: unclear, cluttered UI is a top complaint for Civ VII, Old World, Songs of Syx and EU5 (VaporLens: Songs of Syx, VaporLens: Civ VII). Strong.
VISION.md: partly covered (Figma panels). M6, S once events carry causes.
Stats graphs. VISION.md: covered under Later. CK3 fan tools and DF viewers show demand. M6 or Later, S.
### 3.11 Modding and setup
Content as data files: ages, tech, cultures, names.
Asked for: Unciv's moddable design (GitHub). Civ IV is still called the best largely because of mods (CivFanatics). Strong.
VISION.md: noted in research (Unciv). Cheap if decided early, expensive to retrofit. Keep tech and age tables in data from M4. Later for real mod loading, M.
Scenario and map editor, saved world templates.
Asked for: Ages of Conflict reviews mention its scenario editor 46 times and map and flag editor 24 times (VaporLens). Strong.
Zero-player fit: good if it's only used before the run (setup, not play).
VISION.md: new. Later, L.
### 3.12 Performance
Stay fast late in the run.
Asked for: late-game slowdown is a top complaint for CK3, EU5, Victoria 3, Stellaris, Old World, Millennia and Ara. Strong.
VISION.md: partly covered (less detail far away, 200 regions at the fastest speed in M6). New: add a check that tick time at year 1,000 with peak civ count stays within, say, 1.5 times the tick time at year 100. M6, S.
## 4. Player complaints to design against

These are failures, each with a check an agent can run.

Failure	Who suffers from it	How to guard against it
The world freezes: no conquests, no splits	Civ VI, Ages of Conflict	Across 10 seeds over 1,000 years, the number of civs and the borders keep changing every century
Endless war with no peace	WorldBox, Ages of Conflict	Wars end with terms. Average war length and peace length both fall in a set band
One civ eats the map	Ages of Conflict, EU4 late game	The largest civ's share of land stays below a cap on most seeds, through strain, never a hard rule
Stagnation after the peak	WorldBox, "Eternal China Syndrome"	Every century has at least one big event per continent
Things happen without a visible reason	Victoria 3, Songs of Syx, WorldBox	Every logged event carries a cause
Identity whiplash	Humankind, Civ VII	A civ's name and culture never change in one step without a logged reason
Late-game slowdown	Most Paradox games, Old World, Ara	Year-1,000 tick time check (3.12)
A dumb AI exposed by detailed combat	Civ V and VI	Abstract armies and random-ish targets
## 5. Ideas that clash with zero-player design, or are scope traps

Be careful with these even though players ask for them loudly.

God powers and nudges. WorldBox's whole identity, and most of its top requests (walls 4.2K, sea update 3K, mounts 2.8K, bridges 2.6K) are about texture and spectacle for a god game. VISION.md already cut nudges, and that's right. Borrow the visual ideas only if they're cheap sprites, for example walls on walled towns, which you already plan.
AI narration with a language model, as in Pax Historia. It breaks determinism (same seed, same history), needs a network, and reviewers say it can't stay consistent. If you ever add it, use it only to rephrase events the sim already decided, and keep it optional.
A full character sim for everyone, CK3 style. Ultima Ratio Regum's author fully simulates only a few hundred key actors at once (VISION.md, research section). One ruler and one heir per civ gives most of the story for a tiny fraction of the cost.
Production chains and markets in v1. Victoria 3's best system is also its most opaque, and Victoria 3 and EU5 both slow down late. A watcher can't see a production chain on a pixel map. Wait for the industrial age.
Scripted crises. Stellaris crises work because a player is there to feel threatened. In a history sim a scripted invader breaks "history that feels earned". Use emergent crises whose odds rise from conditions.
A drama director that fights the sim. RimWorld's storytellers work because RimWorld is a game about suffering on purpose. Here, a director that spawns plagues to make things exciting turns your history into a TV script. Keep it to timing nudges, and only if M4 is dull.
Hard anti-snowball rules and resets. Civ VII's age resets are resented as a rubber band. Use strain instead.
Infinite or huge maps. 1.6K votes on IdeaBox, but they cost directly against your 200 to 500 region target.
Unit-level combat. Civ's own AI can't handle it. Abstract strength is enough to watch.
A full Wikipedia-style encyclopedia in v1. It's loved, but it's an L-sized feature with save-size risks. Get the data recorded (pick 2) and build the browser later.
Worlds: History Simulator as a warning. It was rated 4.4 out of 5 and is now "on hold". Diplomacy, government forms and its history log viewer were planned but never shipped (itch). WorldSim (RyanBabij) got the world gen done and not the civ layer. The common failure in this genre is scope, not ideas.
## 6. Where each idea lands in the build plan
Milestone	Ideas from this file (S = small, M = medium)
M1	World sliders (S), reject-and-regenerate check (S)
M2	Nomads and herders as a society type, start (M)
M3	Wars with goals and peace terms (M), civ temperament (S), known civs per civ (S), capital relocation (S), abstract armies (M), start recording history (S), decide culture shares per region (decision)
M4	Mortal rulers and succession (M), succession splits (S), loyalty from distance and culture (S), cause-shaped collapses (M), diffusion and plague over contact links (S), knowledge loss (S), traits from history (S), rebels switching sides (S), chained odds for arcs (S)
M5	Cause field on events (S, contract change), named wars and battles (S), kingdom lifespans (S), world-state era names (S), century chapters (M), claimants and reconquest (M)
M6	Map modes (S each), pin and alerts (S), hall of fame (S), "why" panels (S), late-run speed check (S), replay viewer if time allows (M)
Later	Religion, full government types, vassals, trade routes, markets, coalitions, techs with downsides, assimilation rates, legends browser, scenario editor, mod loading, pacing director if needed

My honest doubt: M3 and M4 pick up a lot here. If the orchestrator finds M4 too heavy, cut in this order: traits from history, chained odds, rebels switching sides, knowledge loss. Rulers, causes and peace terms are the last to cut, because they're what makes it watchable.

## 7. What I couldn't verify
Reddit: reddit.com refused the fetch, so no Reddit thread is cited. Reddit mirror sites were reachable, but I left them out on purpose. Reddit opinion probably matches the forums here, but that's an assumption.
VaporLens counts are an AI summary of Steam reviews, not raw counts. Use them as direction, not as numbers.
Some CivFanatics and designer-notes pages came from the fetch tool's stored copy, dated Oct to Dec 2026, so recent replies may be missing.
The Paradox "stopping the snowball" dev diary (dev diary 11) doesn't name its game on the pages read. Posters refer to CK2.
Not covered: Civ IV and RimWorld Steam review summaries (no page found), Hearts of Iron IV, Ultima Ratio Regum beyond what's in VISION.md, and Songs of Syx beyond its review summary.
Vote counts on IdeaBox are as shown on 18 Dec 2026 and keep changing.
The 1 MB history estimate in pick 2 is my own arithmetic, not measured.
## 8. All sources read

CivFanatics forums

https://forums.civfanatics.com/threads/civ-7-feature-wishlist-whether-reasonable-or-not.690099 (pages 1, 5, 15)
https://forums.civfanatics.com/threads/ideas-for-the-perfect-4x-historical-game.654805/post-15665896
https://forums.civfanatics.com/threads/no-more-specific-cases-more-principles.684609
https://forums.civfanatics.com/threads/splitting-of-civilizations.690361
https://forums.civfanatics.com/threads/am-i-only-one-whos-looking-forward-civil-war-and-civ-partition-in-civ-7.692566
https://forums.civfanatics.com/threads/how-would-you-solve-the-snowballing-endgame-problem.672991/post-16153270
https://forums.civfanatics.com/threads/the-core-of-4x-games-boring-endgame-problem-a-short-essay-about-rapidly-increasing-complexity.677400/
https://forums.civfanatics.com/threads/the-4x-problem-of-snowballing.621076
https://forums.civfanatics.com/threads/things-you-dont-want-to-see-in-civ7-and-its-expansions.690121/page-2
https://forums.civfanatics.com/threads/maybe-my-biggest-gripe-about-the-game-is.672721/post-16145574
https://forums.civfanatics.com/threads/why-is-old-world-currently-sitting-on-mixed-ratings-on-steam.678130
https://forums.civfanatics.com/threads/ai-not-conquering-each-other-kills-this-game-for-me.664289/page-2
https://forums.civfanatics.com/threads/do-you-want-an-ai-that-can-make-reasoned-choices.675996
https://forums.civfanatics.com/threads/why-civ-6s-ai-sucks.646173/
https://forums.civfanatics.com/threads/dynamic-collapses.495764/post-12435650
https://forums.civfanatics.com/threads/poll-did-you-like-the-new-era-system-overall.695457/page-2
https://forums.civfanatics.com/threads/how-to-repair-the-age-transition-system-not-a-civ-game-opinions-and-suggestions.697985/page-18
https://forums.civfanatics.com/threads/civ-vii-post-mortem-crafting-a-redemption-arc.699434/page-9
https://forums.civfanatics.com/threads/describe-your-perfect-civ7.673150
https://forums.civfanatics.com/threads/how-important-should-be-trade-routes-in-civ7-and-how-should-they-work.679860/latest
https://forums.civfanatics.com/threads/what-if-religions-couldnt-be-controlled-only-welcomed-or-suppressed.698907
https://forums.civfanatics.com/threads/diplomacy-improvements-more-unique-ai-behavior-and-realistic-relationships.666810
https://forums.civfanatics.com/threads/what-do-we-think-of-religion-in-civ-vi.666703
https://forums.civfanatics.com/threads/from-the-devs-improved-map-generation.699994/latest
https://forums.civfanatics.com/threads/map-script-perfectworld-py.239982/
https://forums.civfanatics.com/threads/no-replay-at-the-end.603020
https://forums.civfanatics.com/threads/why-is-civ4-still-the-best-civ-game.677427/latest

Paradox forums and dev diaries

https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-0-the-vision.1265472
https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-17-governments-vassal-management-laws-and-raiding.1352640
https://admin-forum.paradoxplaza.com/forum/developer-diary/ck3-dev-diary-79-an-update-on-cultures.1495786
https://admin-forum.paradoxplaza.com/forum/threads/the-game-cant-be-cutthroat-if-ai-characters-are-never-cut-throat.1721351/latest
https://forum.paradoxplaza.com/forum/threads/honest-opinion-from-a-ckii-fan.1452172/
https://forum.paradoxplaza.com/forum/threads/yet-another-partition-gripe.1478811/post-27605842
https://admin-forum.paradoxplaza.com/forum/threads/please-implement-some-kind-of-decay-system-for-empires-and-large-realms.1262633
https://admin-forum.paradoxplaza.com/forum/developer-diary/dev-diary-11-stopping-the-snowball.896247/page-5 (and page 9)
https://admin-forum.paradoxplaza.com/forum/threads/prevent-snowballing-ensure-difficulty-scale-accordingly.1729598
https://admin-forum.paradoxplaza.com/forum/threads/do-not-prevent-world-conquest.1744900/latest
https://admin-forum.paradoxplaza.com/forum/threads/ai-still-very-unbalanced.1735183
https://admin-forum.paradoxplaza.com/forum/threads/now-that-imperator-rome-is-officially-in-legacy-what-were-the-flaws-of-the-game-that-could-have-been-fixed.1535510/post-28373201
https://admin-forum.paradoxplaza.com/forum/threads/what-gameplay-mechanics-to-prevent-late-game-boredom-avoiding-just-being-a-map-painting-exercise-of-whole-world.1728406/post-30168658
https://admin-forum.paradoxplaza.com/forum/threads/is-map-painting-a-core-identity-of-europa-universalis.1492888/latest
https://admin-forum.paradoxplaza.com/forum/threads/what-victoria-2-stuff-are-you-missing.1734660/post-30284868
https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-30-late-game-crises.921629/post-21007473
https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-261-challenge-accepted.1538708/post-28425437
https://admin-forum.paradoxplaza.com/forum/developer-diary/stellaris-dev-diary-43-the-fallen.965642/post-21841457
https://forum.paradoxplaza.com/forum/threads/stellaris-empires-never-vote-to-declare-fallen-empire-a-crisis-while-they-are-being-destroyed-by-them-in-a-total-war.1664895/
https://forum.paradoxplaza.com/forum/threads/a-history-of-the-world-according-to-paradox-a-hands-off-aar-part-two.652244/
https://admin-forum.paradoxplaza.com/forum/threads/watching-ai-vs-ai-replays.1714309
https://forum.paradoxplaza.com/forum/threads/mod-war-alerts-customisable-war-notifications.1435936/
https://admin-forum.paradoxplaza.com/forum/threads/suggestion-end-game-playback.701665/latest
https://forum.paradoxplaza.com/forum/threads/map-timelaps.1272381
https://admin-forum.paradoxplaza.com/forum/threads/tool-ck3-history-extractor.1681646/post-29651326
https://admin-forum.paradoxplaza.com/forum/developer-diary/victoria-3-dev-diary-115-graveyard-of-empires.1674107
https://paradoxinteractive.com/games/victoria-3/news/dev-diary-47-conversion-and-assimilation
https://www.paradoxinteractive.com/games/victoria-3/news/victoria-3-dev-diary-59-ai

Steam review summaries (VaporLens)

Civ V https://vaporlens.app/app/8930/sid_meiers_civilization_v , Civ VI https://vaporlens.app/app/289070/sid_meiers_civilization_vi , Civ VII https://vaporlens.app/app/1295660/sid_meiers_civilization_vii
Humankind https://vaporlens.app/app/1124300/humankind™ , Old World https://vaporlens.app/app/597180/old_world , Millennia https://vaporlens.app/app/1268590/millennia.md , Ara https://vaporlens.app/app/2021880/ara_history_untold_anniversary_edition
CK3 https://vaporlens.app/app/1158310/crusader_kings_iii , Victoria 3 https://vaporlens.app/app/529340/victoria_3 , EU5 https://vaporlens.app/app/3450310/europa_universalis_v , Stellaris https://vaporlens.app/app/281990/stellaris/stats/details
WorldBox https://vaporlens.app/app/1206560/world_box_god_simulator.md , Ages of Conflict https://vaporlens.app/app/2186320/ages_of_conflict_world_war_simulator , Songs of Syx https://vaporlens.app/app/1162750/songs_of_syx.md

WorldBox suggestion boards

https://ideabox.featureupvote.com/ (top list), https://ideabox.featureupvote.com/?tag=UI , https://ideabox.featureupvote.com/?tag=AI
https://ideabox.featureupvote.com/suggestions/255235/war-statistics
https://ideabox.featureupvote.com/suggestions/256018/comment/375227
https://ideabox.featureupvote.com/suggestions/626977/comment/698888
https://bugbox.featureupvote.com/suggestions/625953/comment/697924
https://bugbox.featureupvote.com/suggestions/370439/plans-and-plots-diplomacy-as-a-whole-never-happen-bug
https://res.cloudinary.com/featureupvote/raw/upload/v1781353502/Worldbox_Statecraft_Update_Proposal_raljye.txt

Steam discussions

https://steamcommunity.com/app/1206560/discussions/0/3195866557253701634
https://steamcommunity.com/app/1206560/discussions/0/3418808914570182207
https://steamcommunity.com/app/975370/discussions/0/7529517132612540047
https://steamcommunity.com/app/975370/discussions/0/3716062978744447187
https://steamcommunity.com/app/294100/discussions/0/3374907062168342428
https://steamcommunity.com/app/281990/discussions/0/1318836262664624739
https://steamcommunity.com/app/281990/discussions/0/1694922980051049335/

itch.io

https://jokupelle.itch.io/ages-of-conflict/comments?before=6 , https://jokupelle.itch.io/ages-of-conflict/comments?after=845 , https://itch.io/post/6523178
https://drtardigrade.itch.io/worldhistorysim
https://bucephalus.itch.io/cultgame/devlog/773973/procedurally-generated-world-history-in-cultgame

Design writing and press

https://www.designer-notes.com/old-world-designer-notes-7-characters/ , https://www.designer-notes.com/?p=1733
https://acoup.blog/2021/05/07/collections-teaching-paradox-europa-universalis-iv-part-ii-red-queens/
https://acoup.blog/2022/10/07/collections-teaching-paradox-crusader-kings-iii-part-iii-constructivisting-a-kingdom/
https://axiomsofdominion.substack.com/p/snowballing-map-painting-blobbing
https://scanlines.substack.com/p/my-first-125-hours-of-europa-universalis
https://tobolds.blogspot.com/2025/11/history-in-eu5.html
https://forums.penny-arcade.com/discussion/184778/crusader-kings-2-charlemagne-vs-carloman-fratricide-2-0/p3
https://www.pcgamer.com/au/why-i-love-fallen-empires-in-stellaris
https://www.pcgamesn.com/europa-universalis-5/dev-diary-pops
https://www.pcgamesn.com/civilization-vi/mod-endgame-replay
https://www.pcgamer.com/games/strategy/civilization-7s-game-changing-update-was-personally-challenging-for-its-creative-director-as-being-able-to-play-as-a-single-civ-wasnt-part-of-the-original-vision/
https://www.pcgamer.com/super-worldbox-impressions
https://www.pcgamer.com/randomly-generate-all-of-human-history-in-this-crusader-kings-2-mod-inspired-by-dwarf-fortress/
https://www.pcgamer.com/games/strategy/the-challenges-of-developing-the-colony-sim-from-dungeon-keeper-to-dwarf-fortress-and-beyond/
https://www.gamedeveloper.com/design/dwarf-fortress-and-rimworld-tell-very-different-stories
https://gamedeveloper.com/design/rimworld-dwarf-fortress-and-procedurally-generated-story-telling
https://rimworldwiki.com/wiki/AI_Storytellers
https://lilys.ai/notes/1141351 (transcript notes of Tynan Sylvester's GDC talk)
https://dwarffortresswiki.org/legends , https://dwarffortresswiki.org/index.php/Ages , https://dwarffortresswiki.org/Utility:Legends_viewer , https://www.dwarffortresswiki.org/index.php/World
https://newreleases.io/project/github/Kromtec/LegendsViewer-Next/release/v1.1.0
https://pcgworkshop.com/archive/grinblat2017subverting.pdf
https://mkremins.github.io/blog/history-generation-epitaph
https://hackaday.com/2025/06/25/simulating-empires-with-procedurally-generated-history
https://www.startuphub.ai/ai-news/reviews/2026/pax-historia-review-ai-grand-strategy-game.md
https://www.Github.com/yairm210/Unciv
