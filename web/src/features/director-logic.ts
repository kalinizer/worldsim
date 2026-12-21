import type { Speed } from "../contract";

/** One year at a time is easy to follow at this speed: one year every ten seconds. */
export const WATCH: Speed = 0.1;
/** The speed a skip runs at. */
export const SKIP: Speed = 100;
/** Years without an event at or above `calmBelow` before the director speeds up (0028). */
export const CALM_YEARS = 50;
/** Two slow-downs for things outside the pins are at least this many years apart. */
export const SLOW_GAP = 30;

export interface DirectorSettings {
  /** 0002 and 1308: slow to watch speed for a big event near the camera, in a pin or at a climax. */
  autoSlow: boolean;
  /** 1309: coronations, foundings of realms and declarations of war always slow playback. */
  moments: boolean;
  /** 0034: the year an age begins runs at watch speed. */
  ages: boolean;
  /** 0028: speed up one step after fifty quiet years. */
  calm: boolean;
  /** 0880: the camera cuts to big events at watch speed, with a caption. */
  cuts: boolean;
  /** 0924: at the turn of each century the camera tours the greatest realms. */
  tour: boolean;
  /** Importance an event needs to slow playback, 50 to 95. */
  threshold: number;
}

export const DEFAULT_DIRECTOR: DirectorSettings = { autoSlow: true, moments: false, ages: true, calm: true, cuts: true, tour: false, threshold: 80 };

/** What the director knows about one event of the year. */
export interface Seen {
  id: number;
  importance: number;
  /** A coronation, a new realm or a declaration of war. */
  moment: boolean;
  /** Names a pinned realm or person. */
  pinned: boolean;
  /** On screen, near the camera. */
  near: boolean;
  /** Part of an arc that is still going. */
  climax: boolean;
}

export interface Decision {
  /** The speed to run at now. */
  speed: Speed;
  /** Why, in a few words, for the rate line. Empty when the watcher's own speed runs. */
  reason: string;
  /** The event to cut to, or 0. */
  cutTo: number;
}

/** The step above a speed on the ladder. */
export function stepUp(speed: Speed): Speed {
  const ladder: Speed[] = [0.1, 0.5, 1, 5, 10, 25, 100];
  const at = ladder.indexOf(speed);
  return at < 0 ? speed : (ladder[Math.min(ladder.length - 1, at + 1)] ?? speed);
}

/** How much an event must matter to end a skip (0012). */
export const SKIP_UNTIL = 75;

/**
 * Decides the playback speed from the watcher's own choice and what happened this year. It only ever
 * changes how many years run a second, never the length of a year. Pure, so it is easy to test.
 */
export class Director {
  /** The speed the watcher picked. */
  chosen: Speed = 1;
  /** Running fast until something matters. */
  skipping = false;
  #slowUntil = -Infinity;
  #lastSlow = -Infinity;
  #lastBig: number | null = null;
  #reason = "";

  constructor(public settings: DirectorSettings = DEFAULT_DIRECTOR) {}

  /** The watcher picked a speed: their choice wins and any override ends. */
  choose(speed: Speed, year: number): void {
    this.chosen = speed;
    this.skipping = false;
    this.#slowUntil = -Infinity;
    this.#lastBig = year;
  }

  /** Starts a skip to the next interesting thing. */
  skip(): void {
    this.skipping = true;
  }

  /** One year went by. `ageBegan` is true in the year a new age is first reached. */
  year(year: number, seen: readonly Seen[], ageBegan: boolean): Decision {
    const s = this.settings;
    if (this.#lastBig === null) this.#lastBig = year;
    const big = seen.filter((e) => e.importance >= Math.min(s.threshold, 60));
    if (big.length > 0) this.#lastBig = year;
    let cutTo = 0;

    if (this.skipping) {
      const found = seen.filter((e) => e.importance >= SKIP_UNTIL || e.moment).sort(byImportance)[0];
      if (!found) return { speed: SKIP, reason: "Skipping to the next big event", cutTo: 0 };
      this.skipping = false;
      this.#slowUntil = year + 1;
      this.#lastSlow = year;
      this.#reason = "Found something";
      return { speed: WATCH, reason: this.#reason, cutTo: found.id };
    }

    if (this.chosen === 0) return { speed: 0, reason: "", cutTo: 0 };

    const triggers = seen.filter(
      (e) =>
        (s.moments && e.moment) ||
        (s.autoSlow && e.importance >= s.threshold && (e.pinned || e.near || e.importance >= 90)) ||
        (s.autoSlow && e.climax && e.importance >= s.threshold - 15) ||
        (s.autoSlow && e.pinned && e.importance >= 50),
    );
    const pinnedTrigger = triggers.some((e) => e.pinned);
    const mayslow = this.chosen > WATCH && (pinnedTrigger || year - this.#lastSlow >= SLOW_GAP);
    if (triggers.length > 0 && mayslow) {
      this.#slowUntil = year + 1;
      this.#lastSlow = year;
      const top = [...triggers].sort(byImportance)[0]!;
      this.#reason = top.moment && s.moments ? "A watch moment" : top.pinned ? "Something happened to a pin" : top.climax ? "A story reaches its climax" : "A big event";
      cutTo = s.cuts ? top.id : 0;
    } else if (triggers.length > 0 && s.cuts && this.chosen <= 1) {
      // Already slow: no change of speed, but the camera still cuts to it.
      cutTo = [...triggers].sort(byImportance)[0]!.id;
    } else if (ageBegan && s.ages && this.chosen > WATCH) {
      this.#slowUntil = year + 1;
      this.#lastSlow = year;
      this.#reason = "A new age begins";
    }
    if (year <= this.#slowUntil) return { speed: WATCH, reason: this.#reason, cutTo };

    if (s.calm && year - this.#lastBig >= CALM_YEARS) {
      return { speed: stepUp(this.chosen), reason: "Quiet years, faster", cutTo };
    }
    return { speed: this.chosen, reason: "", cutTo };
  }
}

function byImportance(a: Seen, b: Seen): number {
  return b.importance - a.importance || a.id - b.id;
}

const KEY = "worldsim.director";

export function loadDirector(storage: Pick<Storage, "getItem"> | null = safeStorage()): DirectorSettings {
  try {
    const saved = JSON.parse(storage?.getItem(KEY) ?? "null") as Partial<DirectorSettings> | null;
    if (!saved || typeof saved !== "object") return { ...DEFAULT_DIRECTOR };
    const flag = (key: keyof DirectorSettings) => (typeof saved[key] === "boolean" ? saved[key] : DEFAULT_DIRECTOR[key]) as boolean;
    const threshold = typeof saved.threshold === "number" ? Math.min(95, Math.max(50, saved.threshold)) : DEFAULT_DIRECTOR.threshold;
    return { autoSlow: flag("autoSlow"), moments: flag("moments"), ages: flag("ages"), calm: flag("calm"), cuts: flag("cuts"), tour: flag("tour"), threshold };
  } catch {
    return { ...DEFAULT_DIRECTOR };
  }
}

export function saveDirector(settings: DirectorSettings, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // A full or blocked storage only means the settings are not kept.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** 0924: realms the century tour visits. */
export const TOUR_STOPS = 3;
/** Milliseconds the tour rests on each capital. */
export const TOUR_STOP_MS = 2600;

/** 0924: whether the years from `before` (exclusive) to `now` (inclusive) cross into a new century. */
export const newCentury = (before: number, now: number): boolean => now > before && Math.floor(now / 100) > Math.floor(before / 100);

/** 0924: the capitals of the biggest realms, as regions, biggest first, each region once. */
export function tourStops(realms: readonly { capital: number }[], regionOf: (settlement: number) => number | undefined): number[] {
  const out: number[] = [];
  for (const realm of realms) {
    const region = regionOf(realm.capital);
    if (region && !out.includes(region)) out.push(region);
    if (out.length === TOUR_STOPS) break;
  }
  return out;
}
