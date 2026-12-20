import type { Battle } from "../contract";

/** Battles between the same two realms this many years apart or more belong to different wars. */
export const WAR_GAP = 15;

/** Two outlined blades crossed, hilts in the winner's colors. */
export const SWORDS = [
  "11...11",
  "121.121",
  ".12121.",
  "..121..",
  ".15151.",
  "151.151",
  "11...11",
];

/**
 * 0629: the decisive battle of each war: the named fight with the most dead. Battles between the
 * same two realms belong to one war until they pause for `WAR_GAP` years. Ties go to the earlier fight.
 */
export function decisiveBattles(battles: readonly Battle[]): Battle[] {
  const wars = new Map<string, { last: number; best: Battle }[]>();
  const sorted = battles.filter((b) => b.name !== "").sort((a, b) => a.year - b.year || a.id - b.id);
  for (const battle of sorted) {
    const key = battle.winner < battle.loser ? `${battle.winner}-${battle.loser}` : `${battle.loser}-${battle.winner}`;
    const list = wars.get(key) ?? [];
    const war = list.at(-1);
    if (war && battle.year - war.last < WAR_GAP) {
      war.last = battle.year;
      if (battle.fallen > war.best.fallen) war.best = battle;
    } else {
      list.push({ last: battle.year, best: battle });
    }
    wars.set(key, list);
  }
  return [...wars.values()].flat().map((w) => w.best).sort((a, b) => a.year - b.year || a.id - b.id);
}
