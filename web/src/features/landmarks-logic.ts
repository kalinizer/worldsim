import type { HistoryEvent } from "../contract";

/** Turning points the map keeps a stone for at most, the most important first. */
export const MOST_LANDMARKS = 16;

/** 0851: the turning points of history up to `year` that keep a stone on the map: epochs and the
 * greatest events, one per region, the most important first. */
export function landmarks(events: readonly Pick<HistoryEvent, "id" | "year" | "region" | "epoch" | "importance">[], year: number): { id: number; region: number }[] {
  const picked = events
    .filter((e) => e.year <= year && e.region > 0 && (e.epoch || e.importance >= 95))
    .sort((a, b) => Number(b.epoch) - Number(a.epoch) || b.importance - a.importance || a.id - b.id);
  const out: { id: number; region: number }[] = [];
  const used = new Set<number>();
  for (const e of picked) {
    if (used.has(e.region)) continue;
    used.add(e.region);
    out.push({ id: e.id, region: e.region });
    if (out.length === MOST_LANDMARKS) break;
  }
  return out;
}

/** A small standing stone, 5x7. 1 ink, 3 stone, 4 sand. */
export const STONE = ["..1..", ".131.", ".131.", ".141.", ".131.", "13331", "11111"];
