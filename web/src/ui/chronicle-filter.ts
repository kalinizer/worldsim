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
}

/** Whether an event passes the filter. Search looks at the text, the civs and the place. */
export function matches(event: HistoryEvent, filter: Filter, store: Store, places: readonly string[]): boolean {
  if (filter.type !== null && event.type !== filter.type) return false;
  if (filter.turning && !event.epoch) return false;
  if (filter.civ !== null && !event.civs.includes(filter.civ)) return false;
  const words = filter.search.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const names = event.civs.map((id) => store.civs.get(id)?.name ?? "");
  const text = [plainText(event.text), places[event.region] ?? "", ...names].join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}
