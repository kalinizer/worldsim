import type { HistoryEvent, Stat } from "../contract";
import { centuryOf } from "../year";

/** Key events a chapter card shows unless told otherwise. */
export const DEFAULT_KEY_EVENTS = 5;

/** Fewer events than this in a century and no theme stands out. */
const QUIET_BELOW = 3;

/** Three names for a century, in the order of the event types. Mirrors the story panel. */
const NAMES: readonly (readonly [string, string, string])[] = [
  ["Swords and Banners", "The Iron Years", "Fire on the Borders"],
  ["New Hearths", "The Founders", "Seeds of Cities"],
  ["Oaths and Envoys", "The Long Talks", "Treaties in Wax"],
  ["Bright Ideas", "The Curious Hands", "A Century of Firsts"],
  ["Falling Houses", "Crumbling Crowns", "The Great Unraveling"],
  ["Gods and Pilgrims", "Temples Rising", "The Faithful"],
  ["Fire and Flood", "Hard Years", "The Shaking Earth"],
  ["Songs and Stone", "The Makers", "Painted Walls"],
  ["Coin and Cargo", "The Market Years", "Caravans and Ledgers"],
  ["Crowns and Councils", "The Intrigues", "Seats of Power"],
  ["Over the Horizon", "Far Shores", "The Wayfarers"],
];
const QUIET = ["A Quiet Century", "The Long Calm", "Years Without News"];

/** One event as a card tells it: plain text and the fields needed to open it. */
export interface StoryEvent {
  id: number;
  year: number;
  type: number;
  civs: number[];
  region: number;
  major: boolean;
  epoch: boolean;
  text: string;
  cause: number | null;
  why: string;
}

/** The high points of a chapter's decade records, taken only from the stats. */
export interface ChapterNumbers {
  populationPeak: number;
  populationPeakYear: number;
  mostWars: number;
  mostCivs: number;
  mostSettlements: number;
  furthestAge: number;
}

/** A chapter as a cover card: its span, name and the events and numbers that marked it. */
export interface StoryCard {
  century: number;
  fromYear: number;
  toYear: number;
  title: string;
  subtitle: string;
  /** All events in the century, not only the ones on the card. */
  eventCount: number;
  keyEvents: StoryEvent[];
  /** Null while no decade of the century has a stat record yet. */
  numbers: ChapterNumbers | null;
}

/** First and last year of a century. Centuries run -2, -1, 1, 2: there is no year 0 and no century 0. */
export function centuryYears(century: number): { fromYear: number; toYear: number } {
  if (century > 0) return { fromYear: (century - 1) * 100 + 1, toYear: century * 100 };
  if (century < 0) return { fromYear: century * 100 + 1, toYear: (century + 1) * 100 };
  // Not produced by centuryOf, but keep the result a full century if asked for.
  return { fromYear: 1, toYear: 100 };
}

/** A century picks one of its three names by its number, so neighbors differ and a century never changes name. */
function pick(century: number): number {
  return ((century % 3) + 3) % 3;
}

/** Plain event text, without the asterisks that mark names for bold. */
function plain(text: string): string {
  return text.replaceAll("*", "");
}

function toStoryEvent(event: HistoryEvent): StoryEvent {
  return {
    id: event.id,
    year: event.year,
    type: event.type,
    civs: [...event.civs],
    region: event.region,
    major: event.major,
    epoch: event.epoch,
    text: plain(event.text),
    cause: event.cause ?? null,
    why: event.why ?? "",
  };
}

function significance(event: HistoryEvent): number {
  return event.epoch ? 5 : event.major ? 3 : 1;
}

/**
 * The events worth putting on a card, oldest first. Epochs count most, then major events, then the rest;
 * a tie goes to the earlier year and then the lower id. The input is left untouched.
 */
export function keyEventsOf(events: readonly HistoryEvent[], limit = DEFAULT_KEY_EVENTS): StoryEvent[] {
  const take = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  if (take === 0 || events.length === 0) return [];
  const chosen = [...events]
    .sort((a, b) => significance(b) - significance(a) || a.year - b.year || a.id - b.id)
    .slice(0, take);
  chosen.sort((a, b) => a.year - b.year || a.id - b.id);
  return chosen.map(toStoryEvent);
}

/**
 * The highest values the decade stats reach in a century. Ties go to the earlier year.
 * Null when the century has no stat records.
 */
export function chapterNumbersOf(stats: readonly Stat[], century: number): ChapterNumbers | null {
  const rows = stats.filter((stat) => centuryOf(stat.year) === century).sort((a, b) => a.year - b.year);
  const first = rows[0];
  if (!first) return null;
  let people = first;
  let wars = first;
  let civs = first;
  let settlements = first;
  let age = first;
  for (const row of rows) {
    if (row.population > people.population) people = row;
    if (row.wars > wars.wars) wars = row;
    if (row.civs > civs.civs) civs = row;
    if (row.settlements > settlements.settlements) settlements = row;
    if (row.furthestAge > age.furthestAge) age = row;
  }
  return {
    populationPeak: people.population,
    populationPeakYear: people.year,
    mostWars: wars.wars,
    mostCivs: civs.civs,
    mostSettlements: settlements.settlements,
    furthestAge: age.furthestAge,
  };
}

/** A century's title and one-line subtitle, from what mostly happened in it. */
function chapterName(
  century: number,
  events: readonly HistoryEvent[],
  civName: (id: number) => string,
): { title: string; subtitle: string } {
  const weight = new Map<number, number>();
  const mentions = new Map<number, number>();
  for (const event of events) {
    weight.set(event.type, (weight.get(event.type) ?? 0) + significance(event));
    for (const id of new Set(event.civs)) mentions.set(id, (mentions.get(id) ?? 0) + (event.major ? 2 : 1));
  }
  if (events.length < QUIET_BELOW) {
    return {
      title: QUIET[pick(century)]!,
      subtitle: events.length === 0 ? "Nothing was written down." : "Little was written down.",
    };
  }
  let theme = 0;
  let most = -1;
  for (const [type, value] of [...weight].sort(([a], [b]) => a - b)) {
    if (value > most) {
      theme = type;
      most = value;
    }
  }
  const lead = [...mentions].sort(([ia, a], [ib, b]) => b - a || ia - ib)[0];
  const names = NAMES[theme] ?? NAMES[0]!;
  return {
    title: names[pick(century)]!,
    subtitle: lead ? `Most often in the news: ${civName(lead[0])}.` : "",
  };
}

function buildCard(
  century: number,
  events: readonly HistoryEvent[],
  stats: readonly Stat[],
  civName: (id: number) => string,
  limit: number,
): StoryCard {
  const { fromYear, toYear } = centuryYears(century);
  const { title, subtitle } = chapterName(century, events, civName);
  return {
    century,
    fromYear,
    toYear,
    title,
    subtitle,
    eventCount: events.length,
    keyEvents: keyEventsOf(events, limit),
    numbers: chapterNumbersOf(stats, century),
  };
}

/**
 * The cover card for one century. `events` and `stats` may hold other centuries;
 * only the records of `century` are used.
 */
export function chapterCard(
  century: number,
  events: readonly HistoryEvent[],
  stats: readonly Stat[],
  civName: (id: number) => string,
  limit = DEFAULT_KEY_EVENTS,
): StoryCard {
  return buildCard(
    century,
    events.filter((event) => centuryOf(event.year) === century),
    stats,
    civName,
    limit,
  );
}

/**
 * One cover card for every century that has an event or a stat record, oldest first.
 * Nothing is invented for centuries with neither.
 */
export function storyCards(
  events: readonly HistoryEvent[],
  stats: readonly Stat[],
  civName: (id: number) => string,
  limit = DEFAULT_KEY_EVENTS,
): StoryCard[] {
  const grouped = new Map<number, HistoryEvent[]>();
  for (const event of events) {
    const century = centuryOf(event.year);
    const list = grouped.get(century);
    if (list) list.push(event);
    else grouped.set(century, [event]);
  }
  const centuries = new Set<number>(grouped.keys());
  for (const stat of stats) centuries.add(centuryOf(stat.year));
  return [...centuries]
    .sort((a, b) => a - b)
    .map((century) => buildCard(century, grouped.get(century) ?? [], stats, civName, limit));
}
