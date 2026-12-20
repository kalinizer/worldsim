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
}

/** The "Big events" chip shows events from this importance up. */
export const BIG_EVENTS = 60;

/** Whether an event passes the filter. Search looks at the text, the civs and the place. */
export function matches(event: HistoryEvent, filter: Filter, store: Store, places: readonly string[]): boolean {
  if (filter.marked && !filter.marked.has(event.id)) return false;
  if (filter.type !== null && event.type !== filter.type) return false;
  if (filter.turning && !event.epoch) return false;
  if (filter.least !== undefined && (event.importance ?? 0) < filter.least) return false;
  if (filter.civ !== null && !event.civs.includes(filter.civ)) return false;
  const words = filter.search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const names = event.civs.map((id) => store.civs.get(id)?.name ?? "");
  const text = [plainText(event.text), places[event.region] ?? "", ...names].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}
