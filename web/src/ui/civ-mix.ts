import type { Lands } from "../contract";

export interface Share {
  id: number;
  /** Whole percent of the realm's people; the shares of a list add up to at most 100. */
  share: number;
}

/**
 * 0204: the three faiths or peoples with the most of a realm's people, by the regions it holds.
 * Each share is rounded down, so a long tail never shows as more than it is.
 */
export function topThree(lands: Lands, civ: number, key: "faith" | "folk"): Share[] {
  const people = new Map<number, number>();
  let total = 0;
  for (let r = 1; r < lands.owner.length; r++) {
    if (lands.owner[r] !== civ) continue;
    const n = lands.population[r] ?? 0;
    total += n;
    const id = lands[key][r] ?? 0;
    if (id) people.set(id, (people.get(id) ?? 0) + n);
  }
  if (total <= 0) return [];
  return [...people]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 3)
    .map(([id, n]) => ({ id, share: Math.floor((n * 100) / total) }))
    .filter((s) => s.share > 0);
}
