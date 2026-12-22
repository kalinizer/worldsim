import type { HistoryEvent } from "../contract";
import type { Store } from "../store";
import { plainText } from "./text";

export interface Filter {
  /** Event type code, or null for all. */
  type: number | null;
  /** Civ id, or null for all. */
  civ: number | null;
  search: string;
  /** Only events that open a new epoch. */
  turning?: boolean;
  /** Only events with at least this importance (0013). */
  least?: number;
  /** Only these events: the bookmarked ones (0863). */
  marked?: ReadonlySet<number>;
  /** 0919: only what this realm could know: its own events, and those of realms it had met by then. */
  knownBy?: { civ: number; met: ReadonlyMap<number, number> };
}

/** 0919: the year a realm first shared an event with each other realm, from the events so far. */
export function firstMet(events: readonly Pick<HistoryEvent, "civs" | "year">[], civ: number): Map<number, number> {
  const met = new Map<number, number>();
  for (const event of events) {
    if (!event.civs.includes(civ)) continue;
    for (const other of event.civs) if (other !== civ && !met.has(other)) met.set(other, event.year);
  }
  return met;
}

/** 0919: whether a realm could know of an event: it is in it, or met one who is before it happened. */
export function knownTo(event: Pick<HistoryEvent, "civs" | "year">, civ: number, met: ReadonlyMap<number, number>): boolean {
  return event.civs.includes(civ) || event.civs.some((other) => (met.get(other) ?? Infinity) <= event.year);
}

/** The "Big events" chip shows events from this importance up. */
export const BIG_EVENTS = 60;

/** Whether an event passes the filter. Search looks at the text, the civs and the place. */
export function matches(event: HistoryEvent, filter: Filter, store: Store, places: readonly string[]): boolean {
  if (filter.marked && !filter.marked.has(event.id)) return false;
  if (filter.type !== null && event.type !== filter.type) return false;
  if (filter.turning && !event.epoch) return false;
  if (filter.least !== undefined && (event.importance ?? 0) < filter.least) return false;
  if (filter.knownBy) {
    if (!knownTo(event, filter.knownBy.civ, filter.knownBy.met)) return false;
  } else if (filter.civ !== null && !event.civs.includes(filter.civ)) return false;
  const words = filter.search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const names = event.civs.map((id) => store.civs.get(id)?.name ?? "");
  const text = [plainText(event.text), places[event.region] ?? "", ...names].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}
