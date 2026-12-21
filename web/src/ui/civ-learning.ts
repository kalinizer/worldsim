import type { HistoryEvent } from "../contract";

/** The event type of discoveries and new ages, in `EVENT_TYPES` order. */
const DISCOVERY = 3;

/** 0377: a realm's own discoveries and new ages, oldest first: its tech timeline. Events where it
 * only appears beside others are left out. */
export function learningOf(events: readonly HistoryEvent[], civ: number): HistoryEvent[] {
  return events.filter((event) => event.type === DISCOVERY && event.civs[0] === civ).sort((a, b) => a.year - b.year || a.id - b.id);
}
