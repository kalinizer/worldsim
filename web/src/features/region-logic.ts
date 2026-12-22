import type { HistoryEvent } from "../contract";
import { LAND } from "../contract";

/** Biome codes as the core numbers them (contract.rs `biome`). */
export const BIOME_NAMES = ["Deep sea", "Shallow sea", "Grassland", "Steppe", "Forest", "Jungle", "Desert", "Tundra", "Snow", "Mountains"] as const;

/** The biome most of a region's cells have. */
export function regionBiome(cellRegion: Uint16Array, biome: Uint8Array, region: number): number {
  const counts = new Array<number>(BIOME_NAMES.length).fill(0);
  for (let i = 0; i < cellRegion.length; i++) if (cellRegion[i] === region) counts[biome[i]!]!++;
  let best = 0;
  for (let b = 1; b < counts.length; b++) if (counts[b]! > counts[best]!) best = b;
  return best;
}

const DROUGHT = /drought|wells ran dry|dry years|rains? failed/i;
/** Years a region's drought record looks back. */
export const DROUGHT_YEARS = 300;

/** 0116: how often drought struck a region lately, as a count and a word. */
export function droughtIndex(events: readonly Pick<HistoryEvent, "year" | "region" | "text" | "why">[], region: number, year: number): { count: number; word: string } {
  let count = 0;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.year > year) continue;
    if (year - e.year > DROUGHT_YEARS) break;
    if (e.region === region && (DROUGHT.test(e.text) || DROUGHT.test(e.why ?? ""))) count++;
  }
  return { count, word: count === 0 ? "No droughts in living memory" : count === 1 ? "One drought in 300 years" : count <= 3 ? `${count} droughts in 300 years` : `Often dry: ${count} droughts in 300 years` };
}

const STATE_WORDS: readonly [number, string][] = [
  [LAND.drought, "drought"],
  [LAND.plague, "plague"],
  [LAND.frozen, "hard frost"],
  [LAND.flooded, "flood"],
  [LAND.smog, "smog"],
  [LAND.fallout, "fallout"],
  [LAND.revolt, "revolt"],
  [LAND.ash, "ash"],
];

/** What troubles the land this year, in words, or null when nothing does. */
export function stateWords(state: number): string | null {
  const words = STATE_WORDS.filter(([bit]) => (state & bit) !== 0).map(([, word]) => word);
  if (words.length === 0) return null;
  const text = words.length === 1 ? words[0]! : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
  return text[0]!.toUpperCase() + text.slice(1);
}

/** The newest events that happened in a region, newest first. */
export function regionEvents(events: readonly HistoryEvent[], region: number, year: number, most = 12): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  for (let i = events.length - 1; i >= 0 && out.length < most; i--) {
    const e = events[i]!;
    if (e.region === region && e.year <= year) out.push(e);
  }
  return out;
}

const WEATHER = /drought|rains? failed|wells ran dry|frost|cold|snow|winter|flood|heat|storm/i;

/** 0102: weather troubles in a region per century, oldest first, for the last `centuries` centuries. */
export function weatherByCentury(events: readonly Pick<HistoryEvent, "year" | "region" | "text">[], region: number, year: number, centuries = 10): number[] {
  const counts = new Array<number>(centuries).fill(0);
  const from = year - centuries * 100;
  for (const e of events) {
    if (e.region !== region || e.year <= from || e.year > year || !WEATHER.test(e.text)) continue;
    counts[Math.min(centuries - 1, Math.floor((e.year - from - 1) / 100))]!++;
  }
  return counts;
}

/** 0182: how often the people of every region are written down for the graph, in years. */
export const PEOPLE_EVERY = 25;
/** The graph shows at most this many points. */
export const PEOPLE_POINTS = 40;

/** 0182: the people of every region every PEOPLE_EVERY years, kept from when the page opened. */
export class RegionPeople {
  #years: number[] = [];
  #rows: Uint32Array[] = [];

  /** Writes down a year's people, if the year is due and not written yet. */
  record(year: number, population: Uint32Array): boolean {
    if (year % PEOPLE_EVERY !== 0 || this.#years.at(-1) === year) return false;
    if (this.#years.length > 0 && year < this.#years.at(-1)!) return false;
    this.#years.push(year);
    this.#rows.push(population.slice());
    return true;
  }

  /** The people of one region at up to PEOPLE_POINTS of the written years, oldest first, spread evenly. */
  series(region: number): { years: number[]; people: number[] } {
    const n = this.#years.length;
    const step = Math.max(1, Math.ceil(n / PEOPLE_POINTS));
    const years: number[] = [];
    const people: number[] = [];
    for (let i = (n - 1) % step; i < n; i += step) {
      years.push(this.#years[i]!);
      people.push(this.#rows[i]![region] ?? 0);
    }
    return { years, people };
  }
}
