import type { HistoryEvent, Stat } from "../contract";
import type { Store } from "../store";
import { make, refill } from "../ui/dom";
import { AGES, formatPeople, paletteColor, plural } from "../ui/text";
import { centuryOf, formatCentury, formatYear } from "../year";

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

// ---- The chapter panel ----
// Story and places lists the chapter names; this panel is where a chapter is opened and read as a cover card.

/** A realm as the chapter panel needs it: its name for subtitles and its color for event dots. */
export interface ChapterCiv {
  readonly name: string;
  readonly color: number;
}

/** What the chapter panel reads. Nothing here is written. */
export interface ChapterSource {
  readonly events: readonly HistoryEvent[];
  readonly stats: readonly Stat[];
  readonly year: number;
  readonly civs: ReadonlyMap<number, ChapterCiv>;
}

/** The name of a realm for chapter subtitles, or a plain stand-in when the store has not got it. */
export function civNamer(civs: ReadonlyMap<number, ChapterCiv>): (id: number) => string {
  return (id) => civs.get(id)?.name ?? "an unknown realm";
}

/** Every chapter the world has so far, oldest first. The current century is included while it is being lived. */
export function chaptersOf(source: ChapterSource, limit = DEFAULT_KEY_EVENTS): StoryCard[] {
  return storyCards(source.events, source.stats, civNamer(source.civs), limit);
}

/**
 * The chapter a panel opens on: the one being lived, or the last one that has been written when the current
 * century has nothing in it yet. Null before any century has a record.
 */
export function currentChapter(cards: readonly StoryCard[], year: number): StoryCard | null {
  const now = centuryOf(year);
  return cards.find((card) => card.century === now) ?? cards.filter((card) => card.century <= now).at(-1) ?? cards[0] ?? null;
}

/** The chapter the pager moves to, wrapping round at both ends. Null only when nothing has been written. */
export function stepChapter(cards: readonly StoryCard[], current: StoryCard | null, by: number): StoryCard | null {
  if (cards.length === 0) return null;
  const at = current ? cards.findIndex((card) => card.century === current.century) : -1;
  const next = at < 0 ? (by > 0 ? 0 : cards.length - 1) : (((at + by) % cards.length) + cards.length) % cards.length;
  return cards[next] ?? null;
}

/** One line for the numbers the century's decade records reached. Empty when no decade was recorded. */
export function chapterNumbersLine(numbers: ChapterNumbers | null): string {
  if (!numbers) return "";
  const parts = [
    `Peak population ${formatPeople(numbers.populationPeak)} in ${formatYear(numbers.populationPeakYear)}`,
    `${plural(numbers.mostWars, "war")} at the worst`,
    plural(numbers.mostCivs, "realm"),
    plural(numbers.mostSettlements, "settlement"),
    `furthest age: ${AGES[numbers.furthestAge] ?? "unknown"}`,
  ];
  return parts.join(" · ");
}

/** The realm color for a key event: the first realm named in it that the store knows, else the default color. */
export function eventColorOf(event: StoryEvent, civs: ReadonlyMap<number, ChapterCiv>): string {
  const first = event.civs.map((id) => civs.get(id)).find((civ) => civ !== undefined);
  return paletteColor(first?.color ?? 0);
}

/** The cover card for one chapter as elements. Text is never treated as HTML. */
export function cardFor(card: StoryCard, year: number, civs: ReadonlyMap<number, ChapterCiv>): HTMLElement {
  const live = card.century === centuryOf(year);
  const span = `${formatYear(card.fromYear)} to ${formatYear(card.toYear)}`;
  const parts: Node[] = [
    make(
      "header",
      { class: "sc-head" },
      make("p", { class: "label" }, formatCentury(card.century)),
      make("h3", { class: "sc-title" }, card.title),
      make("p", { class: "caption" }, `${span}${live ? " · so far" : ""} · ${plural(card.eventCount, "event")}`),
    ),
  ];
  if (card.subtitle) parts.push(make("p", { class: "sc-sub" }, card.subtitle));
  if (card.keyEvents.length > 0) {
    parts.push(
      make(
        "ol",
        { class: "sc-events" },
        ...card.keyEvents.map((event) => {
          const row = make(
            "li",
            { class: "sc-event" },
            make("span", { class: "sc-dot", "aria-hidden": "true" }),
            make("span", { class: "sc-year" }, formatYear(event.year)),
            make("span", { class: "sc-text" }, event.text),
          );
          row.style.setProperty("--color", eventColorOf(event, civs));
          if (event.epoch || event.major) row.append(make("span", { class: "label sc-mark" }, event.epoch ? "World first" : "Major"));
          return row;
        }),
      ),
    );
  }
  if (card.eventCount === 0) parts.push(make("p", { class: "sc-sub" }, "Nothing was written down this century."));
  const numbers = chapterNumbersLine(card.numbers);
  if (numbers) parts.push(make("p", { class: "caption sc-numbers" }, numbers));
  return make("article", { class: "sc-card", "data-century": String(card.century) }, ...parts);
}

/**
 * Wires the key-event rows of a drawn card so a row opens the event behind it, by click, Enter or Space.
 * Rows are in the order of `card.keyEvents`, so the n-th row opens the n-th key event. A row is not a
 * `<button>` because it holds a block of text; `role="button"` and a tab stop make it reachable.
 */
export function wireCard(card: HTMLElement, keyEvents: readonly StoryEvent[], open: (event: StoryEvent) => void): void {
  const rows = card.querySelectorAll<HTMLElement>(".sc-event");
  rows.forEach((row, index) => {
    const event = keyEvents[index];
    if (!event) return;
    row.setAttribute("tabindex", "0");
    row.setAttribute("role", "button");
    const press = (): void => open(event);
    row.addEventListener("click", press);
    row.addEventListener("keydown", (domEvent) => {
      if (domEvent.key !== "Enter" && domEvent.key !== " ") return;
      domEvent.preventDefault();
      press();
    });
  });
}

/** A short key that changes whenever the card, or the year it is read against, changes. */
function cardKey(card: StoryCard | null, year: number): string {
  if (!card) return "none";
  const events = card.keyEvents.map((event) => `${event.id}:${event.year}`).join(",");
  const n = card.numbers;
  const numbers = n ? `${n.populationPeak},${n.populationPeakYear},${n.mostWars},${n.mostCivs},${n.mostSettlements},${n.furthestAge}` : "";
  return `${card.century}|${card.title}|${card.subtitle}|${card.eventCount}|${events}|${numbers}|${centuryOf(year)}`;
}

/** Shown in place of a card before any century has an event or a stat record. */
export const NO_CHAPTER_YET = "No chapter has been written yet. Let the world run.";

/** The pair of elements that draw the chapter card: one filled and one empty. */
export interface ChapterView {
  readonly host: HTMLElement;
  readonly empty: HTMLElement;
}

/** Makes the chapter view: an empty host that `showChapter` fills, and the message shown when there is no card. */
export function chapterView(): ChapterView {
  return { host: make("div", { class: "sc-host" }), empty: make("p", { class: "sc-empty" }, NO_CHAPTER_YET) };
}

/**
 * Draws the chapter card inside `view.host`, or the empty message when no card is there. Skips the work when
 * nothing changed since `last`, so a frame can call it freely. Returns the new key. `open` is called with the
 * key event behind a row when the watcher opens it, by click, Enter or Space.
 */
export function showChapter(
  view: ChapterView,
  card: StoryCard | null,
  year: number,
  civs: ReadonlyMap<number, ChapterCiv>,
  last: string,
  open: (event: StoryEvent) => void = () => {},
): string {
  const key = cardKey(card, year);
  if (key === last) return last;
  if (!card) {
    refill(view.host, view.empty);
    return key;
  }
  const element = cardFor(card, year, civs);
  wireCard(element, card.keyEvents, open);
  refill(view.host, element);
  return key;
}

/** The original event behind a key event, or undefined when the store has not got it yet. */
export function originalOf(event: StoryEvent, store: Pick<Store, "event">): HistoryEvent | undefined {
  return store.event(event.id);
}
