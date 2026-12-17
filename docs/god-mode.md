# The god game

Status: **built, 2026-12-17** (version 5). The idea is the user's: be the god of one people, stop at a year, do a few things, skip 200 years and see what became of them. Where the ideas came from is in `docs/inspiration.md`. The open ones are in `GOD-IDEAS.md`.

Watching without playing stays as it is. Press B, or the sun button, to become a god at any year.

## One round

1. **Look.** Time stands still. Prayers, laws, the people's character and the other gods each have a tab.
2. **Act.** Acts cost favor and show their odds and the reasons for them.
3. **Skip.** 10, 50 or 200 years, or until something big happens.
4. **Read.** Before and after, the turning points, and what came of each act. "What if you hadn't?" plays the same years again without it and compares.

## The parts

| Part | In short | Core file |
|---|---|---|
| Acts | 36 of them, from a small kindness to a plague. Nobody takes orders: a bold ruler reads a dream as war, a careful one as a wall | `acts.rs` |
| Favor and faith | Favor grows with believers. A god that does nothing is forgotten, one that does too much makes people stop trying | `mod.rs` |
| Commandments | 25 laws with four wordings each. They work for centuries, spread to friends, shift their meaning and split peoples | `laws.rs` |
| Prayers | Big ones come from real trouble, small ones from ordinary people. Answering costs less | `prayers.rs` |
| Other gods | Six of ten characters. They act, offer pacts and bets, and are forgotten when nobody prays | `others.rs` |
| People | Chosen children, one family to follow from start to end, and one mortal life you live yourself | `life.rs` |
| What outlives you | Apostles who answer back, relics that gain weight, a ruler who speaks in your voice, the first person to break a law out of kindness, and a great trial if you want one | `legacy.rs` |
| Report and endings | What became of them, and a vote of all realms on the gods when the first ship leaves | `view.rs` |

When a people falls, its god goes where most of the faithful went. The game ends only when the story does: after the vote, or when nobody is left who believes. You can keep watching after that.

## Saved games

Each skip leaves a moment to go back to, in this browser. Going back keeps the other history on the shelf. A game can be copied as a code. It is only the seed and the list of acts, so it loads by playing the history again, and a code works only with the same version of the core.

## Rules it must keep

- The core owns all state. The page sends an act as a request, and the core decides what comes of it.
- Without acts, history is exactly the same, and the golden run does not change.
- A guided people should do better than an unguided one, and still be able to fall.

Measured over 24 worlds by a simple player who acts every 100 years (`cargo run --release --example gods -- 24`): the guided people did better in 75% of them, and was among the three largest realms 48% of the time instead of 30%. In 21 of 24 worlds it still fell at least twice.

## Not built yet

Trials with a goal of their own, playing together, answering prayers on the map, looking at two histories side by side on the map, and most of the art, trade and city ideas.
