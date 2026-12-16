import type { Civ, HistoryEvent } from "../contract";
import { CIV_COLORS } from "../map/palette";
import type { Store } from "../store";
import { make } from "./dom";

export const AGES = ["Tribal", "Ancient", "Medieval"] as const;
export const STAGES = ["Tribe", "Chiefdom", "Kingdom", "Empire"] as const;
export const EVENT_TYPES = ["War", "Founding", "Diplomacy", "Discovery", "Collapse"] as const;
export const RELATIONS = ["Neutral", "Trade", "Allied", "Rival", "At war"] as const;

/** Event text with the names between asterisks in bold. */
export function eventText(text: string): HTMLElement {
  const parts = text.split("*").map((part, index) => (index % 2 === 1 ? make("strong", {}, part) : part));
  return make("span", { class: "event-text" }, ...parts);
}

export function plainText(text: string): string {
  return text.replaceAll("*", "");
}

/** 834, 38,400 or 1.24M */
export function formatPeople(count: number): string {
  if (count < 10_000) return count.toLocaleString("en-US");
  if (count < 1_000_000) return (Math.round(count / 100) * 100).toLocaleString("en-US");
  return `${(count / 1_000_000).toFixed(2)}M`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

export function civColor(civ: Civ | undefined): string {
  return (CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0])[0];
}

/** An event takes the color of its main civ, or of the next one that has a color. */
export function eventColor(event: HistoryEvent, store: Store): string {
  const civs = event.civs.map((id) => store.civs.get(id));
  return civColor(civs.find((civ) => civ?.color) ?? civs[0]);
}
