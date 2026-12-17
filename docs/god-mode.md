# The god game

Status: **proposal, 2026-12-17.** The idea is the user's: be the god of one people, stop at a year, do a few things, skip 200 years and see what became of them. Inspired by the tower stage in SSS-Class Suicide Hunter where every player is the god of a race, and by the sped-up Underworld in Sword Art Online: Alicization.

Watching without playing stays as it is. This is a second way to start a world.

## One round

1. **Look.** Time stands still. You see your people: where they live, who rules, what they believe, what they fear and what they plan.
2. **Act.** You spend favor on a few acts. Each one shows its price and its odds, such as "the chief listens: 60%".
3. **Skip.** 10, 50 or 200 years, or "until something big happens". The map plays the years quickly while you watch. You cannot step in.
4. **Read.** "What became of your people": land, people, towns and faith before and after, the turning points, and a line from each act to what it led to.

A whole history is about 30 rounds at 200 years, or more if you stay closer.

## Acts

You never give orders. You push, and people decide.

| Act | What it does |
|---|---|
| Dream | Puts a plan into a ruler's head: settle the coast, make peace, take the river |
| Teach | A craft comes early: fields, bronze, writing, ships |
| Bless or curse | Good or bad harvests, births or storms for a time |
| Sign in the sky | Courage or fear before a war. Priests decide what it meant |
| Chosen one | A child is born who will be great. Nobody knows at what |
| Holy place | People travel there, and a town may grow |
| Commandment | A law that outlives its age, such as "never strike first" or "welcome strangers" |
| Wrath | Flood, plague or fire on a land. Costly, and your own people may suffer too |

**Commandments are the heart of it.** They work for centuries through everyone who believes them, they bend as generations retell them, and your people can split over what they mean.

**Favor** comes from believers. A god that does nothing is forgotten. A god that does too much raises people who wait for miracles and stop trying.

**Other peoples have gods too**, played by the computer, each with its own character. Some help, some envy, and some are forgotten along the way.

## Why it fits this simulation

- **Time skips are cheap.** 5,500 years take about 5 seconds to calculate, so 200 years take well under one.
- **The realms already think.** They have plans, fears, rivals and friends (`core/src/`, the planning from version 3). An act changes what a plan is worth to them. No language model is needed, so it stays fast, free and offline.
- **Chance stays honest.** All dice are seeded. The same seed with the same acts gives the same history.
- **Saving is small.** A saved game is the seed and the list of acts. That also makes it possible to go back to a year and do something else, and compare both histories.

## Rules it must keep

- The core owns all state. The page sends an act as a request, and the core decides what comes of it.
- Without acts, history is exactly what it is today, and the golden run does not change.
- No act may be a sure win. Measured over many worlds: a guided people should do better than an unguided one, but still fall in a fair share of them.

## Steps

1. **Acts and skips.** Pick a people, favor, four acts (dream, teach, bless, commandment), skips and the report. Playable from here on.
2. **Saves and second chances.** Save, load, go back to an earlier round and compare.
3. **Other gods,** and the other four acts.
4. **A life among them.** Live one mortal life in your own world for a few years at normal speed, then return. From Alicization, and the biggest step, so it comes last.
