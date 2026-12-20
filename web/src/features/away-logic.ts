import type { Civ, HistoryEvent } from "../contract";

/** Gone at least this long before the summary is worth showing. */
export const AWAY_MS = 60_000;
/** And at least this many years must have passed. */
export const AWAY_YEARS = 5;
/** The biggest events listed. */
export const AWAY_EVENTS = 4;

export interface AwaySummary {
  years: number;
  /** The biggest events of the years away, biggest first, then oldest first. */
  top: HistoryEvent[];
  /** All major events in those years, the listed ones included. */
  major: number;
  risen: string[];
  fallen: string[];
}

/** What happened between the year the page was hidden and the year it came back, or null when too little. */
export function awaySummary(
  events: readonly HistoryEvent[],
  civs: ReadonlyMap<number, Civ>,
  from: number,
  to: number,
  goneMs: number,
): AwaySummary | null {
  const years = to - from;
  if (goneMs < AWAY_MS || years < AWAY_YEARS) return null;
  const between = events.filter((e) => e.year > from && e.year <= to);
  const top = [...between].sort((a, b) => b.importance - a.importance || a.year - b.year || a.id - b.id).slice(0, AWAY_EVENTS);
  const risen: string[] = [];
  const fallen: string[] = [];
  for (const civ of civs.values()) {
    if (civ.stage === 0) continue;
    if (civ.foundedYear > from && civ.foundedYear <= to && civ.endedYear === null) risen.push(civ.name);
    if (civ.endedYear !== null && civ.endedYear > from && civ.endedYear <= to && civ.foundedYear <= from) fallen.push(civ.name);
  }
  return { years, top, major: between.filter((e) => e.major).length, risen, fallen };
}

/** "3 realms" or "1 realm". */
const realms = (n: number) => `${n} ${n === 1 ? "realm" : "realms"}`;

/** One plain line on the realms that rose and fell, or empty. */
export function realmsLine(s: AwaySummary): string {
  const parts: string[] = [];
  if (s.risen.length) parts.push(`${realms(s.risen.length)} rose`);
  if (s.fallen.length) parts.push(`${realms(s.fallen.length)} fell`);
  return parts.length ? `${parts.join(" and ")}.` : "";
}
