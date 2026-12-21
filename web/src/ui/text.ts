import type { Civ, HistoryEvent } from "../contract";
import { CIV_COLORS } from "../map/palette";
import type { Store } from "../store";
import { make } from "./dom";

export const AGES = ["Tribal", "Ancient", "Medieval", "Sail", "Industrial", "Modern", "Information", "Space"] as const;
export const STAGES = ["Tribe", "Chiefdom", "Kingdom", "Empire"] as const;
export const EVENT_TYPES = ["War", "Founding", "Diplomacy", "Discovery", "Collapse", "Religion", "Disaster", "Culture", "Economy", "Politics", "Exploration"] as const;
export const SIZES = ["Camp", "Village", "Town", "Walled town", "Castle", "City", "Factory city", "Metropolis"] as const;
export const GOVERNMENTS = ["Chiefdom", "Monarchy", "Republic", "Empire", "Democracy", "Dictatorship", "Theocracy"] as const;
export const PATHS = ["", "Ships", "Gunpowder", "Crafts", "Learning", "Horses"] as const;
export const FAITH_KINDS = ["Folk belief", "Religion", "Sect", "Ideology"] as const;
export const PERSON_KINDS = ["Ruler", "Conqueror", "Prophet", "Inventor", "Artist", "Thinker", "Explorer", "Rebel"] as const;
/** How built up a region is, in six even steps of 0 to 255. */
export const DEV_WORDS = ["Wild", "Settled", "Farmed", "Built up", "Advanced", "Flourishing"];
export const BLOC_KINDS = ["Coalition", "Alliance", "Union", "Trade league"] as const;
export const CLIMATE_ERAS = ["Mild", "Warm", "Cold", "Ice age", "Overheated"] as const;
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

/** 0195: a head count the way people say it: "about 40,000", "about 1.2 million". Two significant
 * figures above a hundred; small counts stay exact. For hover cards and prose, not tables. */
export function aboutPeople(count: number): string {
  if (count < 100) return count.toLocaleString("en-US");
  if (count >= 1_000_000) return `about ${Number((count / 1_000_000).toPrecision(2)).toLocaleString("en-US")} million`;
  return `about ${Number(count.toPrecision(2)).toLocaleString("en-US")}`;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

/** Faith and people colors use the same twelve as the civs. */
export function paletteColor(index: number): string {
  return (CIV_COLORS[index] ?? CIV_COLORS[0])[0];
}

export function civColor(civ: Civ | undefined): string {
  return (CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0])[0];
}

/** An event takes the color of its main civ, or of the next one that has a color. */
export function eventColor(event: HistoryEvent, store: Store): string {
  const civs = event.civs.map((id) => store.civs.get(id));
  return civColor(civs.find((civ) => civ?.color) ?? civs[0]);
}
