import type { HistoryEvent } from "../contract";
import { relationHistory } from "../ui/relation-history";

/** Realms the graph shows at most. */
export const TIE_REALMS = 10;

export interface Tie {
  a: number;
  b: number;
  /** As in `RELATIONS`: 1 trade, 2 allied, 3 rival, 4 at war. Neutral pairs are left out. */
  status: number;
}

/** 0695: what the biggest realms are to each other now, read from the events they share. */
export function currentTies(events: readonly Pick<HistoryEvent, "year" | "type" | "civs" | "text" | "why">[], realms: readonly number[], year: number): Tie[] {
  const shown = new Set(realms);
  // Only events between two shown realms matter, so the list is cut once.
  const shared = events.filter((e) => e.civs.length >= 2 && e.civs.filter((c) => shown.has(c)).length >= 2);
  const out: Tie[] = [];
  for (let i = 0; i < realms.length; i++) {
    for (let j = i + 1; j < realms.length; j++) {
      const spans = relationHistory(shared, realms[i]!, realms[j]!, year);
      const status = spans.at(-1)?.status ?? 0;
      if (status !== 0) out.push({ a: realms[i]!, b: realms[j]!, status });
    }
  }
  return out;
}

/** Places for `count` realms around a circle of `radius` about (cx, cy), the first at the top. */
export function ringPlaces(count: number, cx: number, cy: number, radius: number): { x: number; y: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i / Math.max(1, count)) * 2 * Math.PI;
    return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
  });
}
