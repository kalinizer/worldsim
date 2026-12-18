import type { HistoryEvent, RegionInfo } from "../contract";
import { across } from "../map/round";
import { AGES } from "../ui/text";
import { centuryOf, formatCentury, formatYear } from "../year";

// ---- Chapters ----

export interface Chapter {
  century: number;
  title: string;
  subtitle: string;
}

/** Three names for a century that was mostly about one kind of event, in the order of `EVENT_TYPES`. */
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
/** Fewer events than this and nothing stands out. */
const QUIET_BELOW = 3;

/** Which of the three names a century takes. Neighbors differ, and the same century always gets the same one. */
export function pick(century: number): number {
  return ((century % 3) + 3) % 3;
}

/** The name of a century, from what happened in it. Big events count more, and a tie goes to the lower type. */
export function chapterOf(century: number, events: readonly HistoryEvent[], civName: (id: number) => string): Chapter {
  const weight = new Map<number, number>();
  const mentions = new Map<number, number>();
  for (const event of events) {
    weight.set(event.type, (weight.get(event.type) ?? 0) + (event.epoch ? 5 : event.major ? 3 : 1));
    for (const id of new Set(event.civs)) mentions.set(id, (mentions.get(id) ?? 0) + (event.major ? 2 : 1));
  }
  if (events.length < QUIET_BELOW) return { century, title: QUIET[pick(century)]!, subtitle: events.length === 0 ? "Nothing was written down." : "Little was written down." };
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
  return { century, title: names[pick(century)]!, subtitle: lead ? `Most often in the news: ${civName(lead[0])}.` : "" };
}

/** Events grouped by century, kept up to date as they arrive. */
export class Chapters {
  readonly #events = new Map<number, HistoryEvent[]>();
  readonly #names = new Map<number, { count: number; chapter: Chapter }>();

  add(event: HistoryEvent): void {
    const century = centuryOf(event.year);
    const list = this.#events.get(century);
    if (list) list.push(event);
    else this.#events.set(century, [event]);
  }

  /** The chapter of a century. Remembered until a new event for it arrives. */
  get(century: number, civName: (id: number) => string): Chapter {
    const events = this.#events.get(century) ?? [];
    const known = this.#names.get(century);
    if (known && known.count === events.length) return known.chapter;
    const chapter = chapterOf(century, events, civName);
    this.#names.set(century, { count: events.length, chapter });
    return chapter;
  }

  /** Centuries that have events, oldest first. */
  centuries(): number[] {
    return [...this.#events.keys()].sort((a, b) => a - b);
  }
}

// ---- Age cards ----

export interface Card {
  title: string;
  line: string;
}

export function ageCard(age: number, civ: string | null, year: number): Card {
  return { title: `The ${AGES[age] ?? "Next"} Age`, line: civ ? `${civ} was the first to reach it, in ${formatYear(year)}.` : formatYear(year) };
}

/** Shown as a century begins, naming the one that has just closed. */
export function chapterCard(chapter: Chapter): Card {
  return { title: chapter.title, line: `The ${formatCentury(chapter.century)} closes. ${chapter.subtitle}`.trim() };
}

// ---- Settings and places that are kept between visits ----

export interface StorySettings {
  /** Title cards for ages and centuries. */
  cards: boolean;
  /** The camera flies to big moments. */
  fly: boolean;
}

export const DEFAULT_STORY: StorySettings = { cards: true, fly: false };

export interface Mark {
  id: number;
  name: string;
  x: number;
  y: number;
  zoom: number;
}

export type Seen = { kind: "event"; id: number; text: string } | { kind: "spot"; x: number; y: number; zoom: number; text: string };

const MAX_MARKS = 12;

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function read(key: string, storage: Pick<Storage, "getItem"> | null): unknown {
  try {
    return JSON.parse(storage?.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown, storage: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(key, JSON.stringify(value));
  } catch {
    // A full disk or private mode: what was set lasts until the page closes.
  }
}

const num = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function loadStory(storage: Pick<Storage, "getItem"> | null = safeStorage()): StorySettings {
  const saved = read("story-settings", storage);
  const settings = { ...DEFAULT_STORY };
  if (typeof saved === "object" && saved !== null) {
    for (const name of Object.keys(settings) as (keyof StorySettings)[]) {
      const value = (saved as Record<string, unknown>)[name];
      if (typeof value === "boolean") settings[name] = value;
    }
  }
  return settings;
}

export function saveStory(settings: StorySettings, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  write("story-settings", settings, storage);
}

export function loadMarks(seed: number, storage: Pick<Storage, "getItem"> | null = safeStorage()): Mark[] {
  const saved = read(`story-marks-${seed}`, storage);
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((one): one is Mark => typeof one === "object" && one !== null && num(one.id) && typeof one.name === "string" && num(one.x) && num(one.y) && num(one.zoom))
    .slice(0, MAX_MARKS);
}

export function saveMarks(seed: number, marks: readonly Mark[], storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  write(`story-marks-${seed}`, marks, storage);
}

/** Adds a bookmark with the next free id. Returns the same list when it is full. */
export function addMark(marks: readonly Mark[], name: string, x: number, y: number, zoom: number): Mark[] {
  if (marks.length >= MAX_MARKS) return [...marks];
  const id = marks.reduce((top, mark) => Math.max(top, mark.id), 0) + 1;
  return [...marks, { id, name: name.trim() || "A place", x: Math.round(x), y: Math.round(y), zoom }];
}

export function removeMark(marks: readonly Mark[], id: number): Mark[] {
  return marks.filter((mark) => mark.id !== id);
}

export const MARK_LIMIT = MAX_MARKS;

/** The region whose middle is nearest, going the short way round the world. Its name is the default name of a bookmark. */
export function nearestRegion(regions: readonly RegionInfo[], x: number, y: number, width: number): RegionInfo | null {
  let best: RegionInfo | null = null;
  let bestGap = Infinity;
  for (const region of regions) {
    const gap = Math.hypot(across(x, region.x, width), region.y - y);
    if (gap < bestGap) {
      best = region;
      bestGap = gap;
    }
  }
  return best;
}

export function loadSeen(seed: number, storage: Pick<Storage, "getItem"> | null = safeStorage()): Seen | null {
  const saved = read(`story-last-${seed}`, storage) as Record<string, unknown> | null;
  if (!saved || typeof saved.text !== "string") return null;
  if (saved.kind === "event" && num(saved.id)) return { kind: "event", id: saved.id, text: saved.text };
  if (saved.kind === "spot" && num(saved.x) && num(saved.y) && num(saved.zoom)) return { kind: "spot", x: saved.x, y: saved.y, zoom: saved.zoom, text: saved.text };
  return null;
}

export function saveSeen(seed: number, seen: Seen, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  write(`story-last-${seed}`, seen, storage);
}

// ---- Flying to big moments ----

/** Minimum wall-clock time between two flights, so a busy century does not make the camera dizzy. */
export const FLY_GAP_MS = 7_000;

/** The event worth flying to among this year's, or null. World firsts beat big events. */
export function flightTarget(events: readonly HistoryEvent[]): HistoryEvent | null {
  const usable = events.filter((event) => event.region > 0 && (event.epoch || event.major));
  return usable.find((event) => event.epoch) ?? usable[0] ?? null;
}
