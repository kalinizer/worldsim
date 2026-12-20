import type { HistoryEvent } from "../contract";

/** Seconds of stillness, paused and untouched, before an old event comes up. */
export const IDLE_SECONDS = 30;
/** Seconds each memory stays before the next one. */
export const SHOW_SECONDS = 20;
/** Only events at least this old and this important are remembered. */
export const OLDEST_FIRST_YEARS = 50;
export const MEMORABLE = 55;

/** FNV-1a over a few numbers, so the same world and the same turn give the same pick. */
function mix(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const part of parts) {
    h ^= part & 0xffff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= part >>> 16;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** An old event worth remembering, picked by the seed and how many were shown before. */
export function pickMemory(events: readonly HistoryEvent[], year: number, seed: number, turn: number): HistoryEvent | undefined {
  const pool = events.filter((event) => event.importance >= MEMORABLE && year - event.year >= OLDEST_FIRST_YEARS);
  if (pool.length === 0) return undefined;
  return pool[mix(seed, turn, pool.length) % pool.length];
}

/** "312 years ago" or "1 year ago". */
export function agoText(year: number, then: number): string {
  const ago = year - then;
  return `${ago.toLocaleString("en-US")} ${ago === 1 ? "year" : "years"} ago`;
}
