import type { Civ, HistoryEvent } from "../contract";

/** What the viewer wants to be told about. Big moments of the world (epochs) always count. */
export interface AlertSettings {
  /** Stop the sim on a moment. Off: the banner only shows for a while. */
  pause: boolean;
  wars: boolean;
  collapses: boolean;
  disasters: boolean;
  /** Major events about the city, realm or house that is followed. */
  followed: boolean;
  /** 0003: a new faith is founded. */
  faiths: boolean;
  /** 0003: coronations, new realms and declarations of war (the story layer's watch moments). */
  moments: boolean;
  /** 0003: any event of importance 85 or more. */
  big: boolean;
}

export const DEFAULT_SETTINGS: AlertSettings = {
  pause: true, wars: false, collapses: false, disasters: false, followed: false, faiths: false, moments: false, big: false,
};
/** Importance from which the "big events" rule counts an event. */
export const BIG_IMPORTANCE = 85;

const KEY = "alerts-settings";
/** At 25 years per second a pause every few seconds would be tiresome. */
export const MIN_PAUSE_GAP_MS = 15_000;
/** How long a banner stays when it does not pause. */
export const SHOW_MS = 5_000;
const MAX_WAITING = 3;
/** At high speed a moment is old news after this many years. The chronicle still has it. */
export const OLD_NEWS = 40;

const WAR = 0;
const COLLAPSE = 4;
const RELIGION = 5;
const DISASTER = 6;

/** Reads the saved settings. Broken or missing storage gives the defaults. */
export function loadSettings(storage: Pick<Storage, "getItem"> | null = safeStorage()): AlertSettings {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_SETTINGS };
    const saved = parsed as Record<string, unknown>;
    const settings = { ...DEFAULT_SETTINGS };
    for (const name of Object.keys(settings) as (keyof AlertSettings)[]) {
      if (typeof saved[name] === "boolean") settings[name] = saved[name];
    }
    return settings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AlertSettings, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private mode or a full disk: the settings last until the page closes.
  }
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** What the page knows that decides whether an event counts. */
export interface Context {
  /** Civs that count as great powers right now. */
  greatPowers: ReadonlySet<number>;
  /** Whether the event is about what the viewer follows. */
  aboutFollowed: boolean;
  /** Whether the story layer flagged it as a watch moment. */
  moment?: boolean;
}

/** The five largest realms, and every empire. A war needs two of them. */
export function greatPowers(realms: Iterable<Civ>): Set<number> {
  const alive = [...realms].filter((civ) => civ.endedYear === null);
  const big = alive.sort((a, b) => b.population - a.population || a.id - b.id).slice(0, 5);
  return new Set([...big, ...alive.filter((civ) => civ.stage >= 3)].map((civ) => civ.id));
}

/** Whether an event is worth a banner under these settings. */
export function counts(event: HistoryEvent, settings: AlertSettings, context: Context): boolean {
  if (event.epoch) return true;
  if (settings.followed && event.major && context.aboutFollowed) return true;
  if (settings.wars && event.type === WAR && event.civs.filter((id) => context.greatPowers.has(id)).length >= 2) return true;
  if (settings.collapses && event.type === COLLAPSE) return true;
  if (settings.faiths && event.type === RELIGION && event.major) return true;
  if (settings.moments && context.moment) return true;
  if (settings.big && (event.importance ?? 0) >= BIG_IMPORTANCE) return true;
  return settings.disasters && event.type === DISASTER && event.major;
}

export interface Shown {
  event: HistoryEvent;
  /** The sim should stop and wait for "Continue". */
  pause: boolean;
  /** When a banner that does not pause goes away, in clock milliseconds. */
  until: number;
}

/** The line of banners: one at a time, in order, with a limit on how often the sim stops. The clock is passed in. */
export class Moments {
  #waiting: HistoryEvent[] = [];
  #seen = new Set<number>();
  #lastPause = -Infinity;
  current: Shown | null = null;

  get waiting(): number {
    return this.#waiting.length;
  }

  push(event: HistoryEvent): void {
    if (this.#seen.has(event.id)) return;
    this.#seen.add(event.id);
    this.#waiting.push(event);
    // A flood of moments keeps the newest.
    if (this.#waiting.length > MAX_WAITING) this.#waiting.shift();
  }

  /** Takes the next moment when none is shown and the viewer looks at the present. */
  next(now: number, live: boolean, pauseWanted: boolean, year = -Infinity): Shown | null {
    if (this.current && !this.current.pause && now >= this.current.until) this.current = null;
    if (this.current || !live) return null;
    this.#waiting = this.#waiting.filter((event) => event.year >= year - OLD_NEWS);
    const event = this.#waiting.shift();
    if (!event) return null;
    const pause = pauseWanted && now - this.#lastPause >= MIN_PAUSE_GAP_MS;
    if (pause) this.#lastPause = now;
    this.current = { event, pause, until: now + SHOW_MS };
    return this.current;
  }

  /** Closes the banner. Returns what was shown. */
  dismiss(): Shown | null {
    const before = this.current;
    this.current = null;
    return before;
  }
}
