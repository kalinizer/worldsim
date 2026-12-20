import type { Chapter, HistoryEvent, Person, StoryNote, Tension, Tie } from "../contract";
import { formatYear } from "../year";

/** 0881: at most this many pins. */
export const MOST_PINS = 5;
/** Tension from which a storm cloud shows (1307). Matches the core's omen line. */
export const STORM = 0.6;
export { SPIRAL } from "../story-book";

export interface Pin {
  kind: "civ" | "person";
  id: number;
}

/** Up to five realms or people to keep an eye on. */
export class Pins {
  #pins: Pin[];

  constructor(pins: readonly Pin[] = []) {
    this.#pins = pins.slice(0, MOST_PINS);
  }

  get list(): readonly Pin[] {
    return this.#pins;
  }

  has(kind: Pin["kind"], id: number): boolean {
    return this.#pins.some((pin) => pin.kind === kind && pin.id === id);
  }

  /** Adds a pin, or says why it could not. */
  add(pin: Pin): "added" | "already" | "full" {
    if (this.has(pin.kind, pin.id)) return "already";
    if (this.#pins.length >= MOST_PINS) return "full";
    this.#pins = [...this.#pins, pin];
    return "added";
  }

  remove(kind: Pin["kind"], id: number): void {
    this.#pins = this.#pins.filter((pin) => !(pin.kind === kind && pin.id === id));
  }

  /** Swaps a pin for another in the same place, as when a followed person dies and their heir takes over. */
  replace(from: Pin, to: Pin): void {
    this.#pins = this.#pins.map((pin) => (pin.kind === from.kind && pin.id === from.id ? to : pin));
    this.#pins = this.#pins.filter((pin, index) => this.#pins.findIndex((p) => p.kind === pin.kind && p.id === pin.id) === index);
  }

  /** The realms the pins point at: pinned realms and the realms of pinned people. */
  realms(persons: ReadonlyMap<number, Person>): Set<number> {
    const realms = new Set<number>();
    for (const pin of this.#pins) {
      if (pin.kind === "civ") realms.add(pin.id);
      else {
        const civ = persons.get(pin.id)?.civ;
        if (civ) realms.add(civ);
      }
    }
    return realms;
  }
}

/** Whether an event or note is about a pin. A person counts when their name is in the text. */
export function touchesPins(item: Pick<HistoryEvent, "civs" | "text">, pins: Pins, persons: ReadonlyMap<number, Person>): boolean {
  for (const pin of pins.list) {
    if (pin.kind === "civ" && item.civs.includes(pin.id)) return true;
    if (pin.kind === "person") {
      const name = persons.get(pin.id)?.name;
      if (name && item.text.includes(name)) return true;
    }
  }
  return false;
}

export interface Offer {
  person: number;
  label: string;
}

/**
 * 1301: when a followed person dies, who the camera could follow next: the heir who now rules
 * their realm, their children, and the enemy ruler of the year they died.
 */
export function nextToFollow(
  dead: Person,
  persons: ReadonlyMap<number, Person>,
  rulerOf: (civ: number) => number,
  eventsOfYear: readonly HistoryEvent[],
): Offer[] {
  const offers: Offer[] = [];
  const add = (person: number, label: string) => {
    if (person !== 0 && person !== dead.id && !offers.some((o) => o.person === person) && persons.get(person)?.diedYear === null) {
      offers.push({ person, label });
    }
  };
  if (dead.civ) add(rulerOf(dead.civ), "heir to the throne");
  const children = [...persons.values()].filter((p) => p.parent === dead.id && p.diedYear === null).sort((a, b) => a.bornYear - b.bornYear || a.id - b.id);
  for (const child of children.slice(0, 2)) add(child.id, "child");
  const war = eventsOfYear.find((e) => e.type === 0 && dead.civ !== 0 && e.civs.includes(dead.civ) && e.civs.length > 1);
  const enemy = war?.civs.find((civ) => civ !== dead.civ);
  if (enemy) add(rulerOf(enemy), "the enemy ruler");
  return offers.slice(0, 3);
}

/** 1304: the "Previously" card, from the chapters since the watcher last looked. */
export function previously(chapters: readonly Chapter[], sinceIndex: number): { title: string; lines: string[] } | null {
  const missed = chapters.filter((c) => c.index > sinceIndex);
  if (missed.length === 0) return null;
  if (missed.length === 1) {
    const chapter = missed[0]!;
    return { title: `Previously: ${chapter.title}`, lines: chapter.summary.slice(0, 3) };
  }
  const first = missed[0]!;
  const last = missed[missed.length - 1]!;
  return {
    title: `Previously, ${formatYear(first.startYear)} to ${formatYear(last.endYear)}`,
    lines: missed.slice(-4).map((c) => `${c.title}: ${c.era}.`),
  };
}

/** 1312: what the cover card of a chapter says. */
export function coverOf(chapter: Chapter): { kicker: string; title: string; era: string; years: string } {
  return {
    kicker: `Chapter ${chapter.index}`,
    title: chapter.title,
    era: chapter.era,
    years: `${formatYear(chapter.startYear)} to ${formatYear(chapter.endYear)}`,
  };
}

/** 1307: where to put storm clouds, strongest first, one per region. */
export function storms(tensions: readonly Tension[], threshold = STORM): { region: number; level: number; pair: boolean }[] {
  const byRegion = new Map<number, { region: number; level: number; pair: boolean }>();
  for (const t of tensions) {
    if (t.level < threshold || t.region === 0) continue;
    const known = byRegion.get(t.region);
    if (!known || t.level > known.level) byRegion.set(t.region, { region: t.region, level: t.level, pair: t.other !== 0 });
  }
  return [...byRegion.values()].sort((a, b) => b.level - a.level || a.region - b.region);
}

/** One line for a tie in the relationship strip (1311). */
export function tieLine(tie: Tie, name: (person: number) => string): string {
  const history = tie.history ? ` (${tie.history})` : "";
  return `${name(tie.person)}, ${tie.label}${history}`;
}

/** Notes worth a toast while watching: omens, legends, fulfilled prophecies, turning points. */
export function isToastNote(note: StoryNote): boolean {
  return note.importance >= 50 || note.kind === 0 || note.kind === 3;
}

const PINS_KEY = "worldsim.pins";

/** 0882: a pin whose realm fell or whose person died, kept with its dates. */
export interface Grave {
  kind: Pin["kind"];
  id: number;
  name: string;
  from: number;
  to: number;
}

/** How many graves are kept, newest first. */
export const MOST_GRAVES = 12;
const GRAVES_KEY = "world-history.graves";

/** Adds a grave in front, once, and keeps the newest `MOST_GRAVES`. */
export function addGrave(graves: readonly Grave[], grave: Grave): Grave[] {
  return [grave, ...graves.filter((g) => !(g.kind === grave.kind && g.id === grave.id))].slice(0, MOST_GRAVES);
}

/** "Ur, 1200 BCE to 340 BCE". */
export const graveText = (grave: Grave): string => `${grave.name}, ${formatYear(grave.from)} to ${formatYear(grave.to)}`;

export function loadGraves(seed: number, storage: Pick<Storage, "getItem"> | null = safeStorage()): Grave[] {
  try {
    const saved = JSON.parse(storage?.getItem(`${GRAVES_KEY}.${seed}`) ?? "[]") as unknown;
    if (!Array.isArray(saved)) return [];
    return saved
      .filter(
        (g): g is Grave =>
          typeof g === "object" && g !== null && (g.kind === "civ" || g.kind === "person") && Number.isInteger(g.id) && typeof g.name === "string" && Number.isInteger(g.from) && Number.isInteger(g.to),
      )
      .slice(0, MOST_GRAVES);
  } catch {
    return [];
  }
}

export function saveGraves(seed: number, graves: readonly Grave[], storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(`${GRAVES_KEY}.${seed}`, JSON.stringify(graves));
  } catch {
    // Without storage the graves last until the page closes.
  }
}

export function loadPins(seed: number, storage: Pick<Storage, "getItem"> | null = safeStorage()): Pins {
  try {
    const saved = JSON.parse(storage?.getItem(`${PINS_KEY}.${seed}`) ?? "[]") as unknown;
    if (!Array.isArray(saved)) return new Pins();
    const pins = saved.filter(
      (p): p is Pin => typeof p === "object" && p !== null && (p.kind === "civ" || p.kind === "person") && Number.isInteger(p.id) && p.id > 0,
    );
    return new Pins(pins);
  } catch {
    return new Pins();
  }
}

export function savePins(seed: number, pins: Pins, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(`${PINS_KEY}.${seed}`, JSON.stringify(pins.list));
  } catch {
    // Without storage the pins last until the page closes.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
