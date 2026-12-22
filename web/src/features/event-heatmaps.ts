import type { HistoryEvent, RegionInfo } from "../contract";

/** Cumulative heatmaps of war events and plague deaths, read only from the event list and regions. */

export const WAR = 0;
export const DISASTER = 6;
export const HEAT_STEPS = 5;

export const HEAT_KINDS = ["wars", "plague"] as const;
export type HeatKind = (typeof HEAT_KINDS)[number];

export const HEAT_TITLE: Readonly<Record<HeatKind, string>> = {
  wars: "Wars over the whole run",
  plague: "Plague deaths over the whole run",
};

export interface HeatSpot {
  region: number;
  name: string;
  x: number;
  y: number;
  value: number;
  /** Share of the heatmap's total, 0 to 1. */
  share: number;
  /** 0 for none, otherwise 1 to HEAT_STEPS. */
  level: number;
}

export interface Heatmap {
  kind: HeatKind;
  /** Value per region id. Index 0 is the sea and stays 0. */
  values: Uint32Array;
  /** Hottest region value, 0 when nothing counted. */
  max: number;
  /** Sum of all region values. */
  total: number;
  /** Events of this kind found in the whole list, including ones that add no heat. */
  matched: number;
  /** Events that added to a region. */
  counted: number;
  /** First and last year of the counted events, or null when none. */
  firstYear: number | null;
  lastYear: number | null;
  /** Regions with heat, hottest first, ties going to the lower region id. */
  spots: HeatSpot[];
}

export interface EventHeatmaps {
  wars: Heatmap;
  plague: Heatmap;
}

const PLAGUE_WORDS = /\bsick\b|sickness|the dead|burial|graves|\bdeaths\b|plague|pox|fever|epidemic|pandemic|outbreak|took hold|pestilence|cholera|\bflu\b/i;
const PLAGUE_TRAVEL = /crossed into|\bcaught\b/i;
const CATTLE = /cattle plague|\bherds?\b/i;
const PLAGUE_PEAK = /reached its height|\bby now\b|\bpeaked\b|burial pits/i;

/** True for the core's war category. */
export function isWarEvent(event: Pick<HistoryEvent, "type">): boolean {
  return event.type === WAR;
}

/** True for a disaster event about a plague among people, not cattle. */
export function isPlagueEvent(event: Pick<HistoryEvent, "type" | "text">): boolean {
  if (event.type !== DISASTER) return false;
  if (CATTLE.test(event.text)) return false;
  return PLAGUE_WORDS.test(event.text) || PLAGUE_TRAVEL.test(event.text);
}

function amountOf(number: string, scale: string | undefined): number {
  const value = Number(number.replaceAll(",", ""));
  if (!Number.isFinite(value) || value <= 0) return 0;
  const factor = scale?.toLowerCase() === "million" ? 1_000_000 : scale?.toLowerCase() === "thousand" ? 1_000 : 1;
  return Math.round(value * factor);
}

/** A count in the core's wording: "about 4,000", "about 40 thousand", "about 1.2 million", or plain "4,000 deaths". */
function parseToll(text: string): number {
  const about = /\babout\s+(\d[\d,]*(?:\.\d+)?)\s*(thousand|million)?/i.exec(text);
  if (about) return amountOf(about[1]!, about[2]);
  const before = /(\d[\d,]*(?:\.\d+)?)\s*(thousand|million)?\s*(?:deaths?|dead|people)\b/i.exec(text);
  if (before) return amountOf(before[1]!, before[2]);
  const after = /(?:killing|killed|lost|drowned)\D{0,12}?(\d[\d,]*(?:\.\d+)?)\s*(thousand|million)?/i.exec(text);
  if (after) return amountOf(after[1]!, after[2]);
  return 0;
}

/** Best known final death toll in a plague event. Peak reports are skipped because they repeat a growing count. */
function tollOf(event: Pick<HistoryEvent, "type" | "text">): number {
  if (!isPlagueEvent(event) || PLAGUE_PEAK.test(event.text)) return 0;
  return parseToll(event.text);
}

/** The final death toll a plague event reports, or 0 when it reports none or only a running peak. */
export function plagueDeaths(event: Pick<HistoryEvent, "type" | "text">): number {
  return tollOf(event);
}

/** Turns any positive value into 1 to `steps`, with the maximum at `steps`; zero or bad input gives 0. */
export function heatLevel(value: number, max: number, steps = HEAT_STEPS): number {
  // A NaN step count would otherwise make every result NaN; fall back to the default steps.
  const count = Number.isFinite(steps) ? Math.max(1, Math.floor(steps)) : HEAT_STEPS;
  if (!(value > 0) || !(max > 0)) return 0;
  if (value >= max) return count;
  return Math.min(count, Math.max(1, Math.ceil((value / max) * count)));
}

function emptyHeat(kind: HeatKind, size: number): Heatmap {
  return {
    kind, values: new Uint32Array(size), max: 0, total: 0, matched: 0, counted: 0,
    firstYear: null, lastYear: null, spots: [],
  };
}

function build(kind: HeatKind, events: readonly HistoryEvent[], regions: readonly RegionInfo[]): Heatmap {
  const places = new Map<number, RegionInfo>();
  let highest = 0;
  for (const region of regions) {
    places.set(region.id, region);
    if (region.id > highest) highest = region.id;
  }
  const heat = emptyHeat(kind, highest + 1);
  for (const event of events) {
    let amount = 0;
    if (kind === "wars") {
      if (!isWarEvent(event)) continue;
      heat.matched++;
      amount = 1;
    } else {
      if (!isPlagueEvent(event)) continue;
      heat.matched++;
      amount = tollOf(event);
    }
    if (amount <= 0) continue;
    const region = event.region;
    if (region <= 0 || region >= heat.values.length || !places.has(region)) continue;
    const next = heat.values[region]! + amount;
    heat.values[region] = Math.min(0xffffffff, next);
    heat.total += amount;
    if (heat.values[region]! > heat.max) heat.max = heat.values[region]!;
    heat.counted++;
    if (heat.firstYear === null || event.year < heat.firstYear) heat.firstYear = event.year;
    if (heat.lastYear === null || event.year > heat.lastYear) heat.lastYear = event.year;
  }
  for (let region = 1; region < heat.values.length; region++) {
    const value = heat.values[region]!;
    if (!value) continue;
    const place = places.get(region);
    if (!place) continue;
    heat.spots.push({
      region, name: place.name, x: place.x, y: place.y, value,
      share: heat.total > 0 ? value / heat.total : 0,
      level: heatLevel(value, heat.max),
    });
  }
  heat.spots.sort((a, b) => b.value - a.value || a.region - b.region);
  return heat;
}

/** Counts every war event in the list per region, over the whole run. */
export function warHeatmap(events: readonly HistoryEvent[], regions: readonly RegionInfo[]): Heatmap {
  return build("wars", events, regions);
}

/** Adds the reported final death toll of each plague per region, over the whole run. */
export function plagueHeatmap(events: readonly HistoryEvent[], regions: readonly RegionInfo[]): Heatmap {
  return build("plague", events, regions);
}

/** Both heatmaps in one pass over the events. */
export function eventHeatmaps(events: readonly HistoryEvent[], regions: readonly RegionInfo[]): EventHeatmaps {
  return { wars: build("wars", events, regions), plague: build("plague", events, regions) };
}
