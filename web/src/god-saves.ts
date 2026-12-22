import { CONTRACT_VERSION, type PastAct, type WorldSettings } from "./contract";
import { settingsFromToken, settingsToken } from "./settings";

/** A moment the player can go back to: the start of a skip. */
export interface Round {
  year: number;
  /** How many acts were done by then. */
  acts: number;
  name: string;
  people: number;
}

/** A seed and a list of acts. The core plays them again to load the game. */
export interface Save {
  id: number;
  seed: number;
  /** What was asked of the world generator. Missing in older saves, which means the defaults. */
  settings?: WorldSettings;
  world: string;
  god: string;
  year: number;
  acts: PastAct[];
  rounds: Round[];
  /** The game it branched off from, or 0. */
  from: number;
  /** 0026: the speeds the watcher ran at, as [year, years per second], oldest first. Missing in older saves. */
  speeds?: [number, number][];
}

/** 0026: at most this many speed changes are kept in a save. */
export const MOST_SPEEDS = 400;

/** 0026: the log with one more speed change. A change in the same year replaces the last one; the same speed is not logged twice. */
export function logSpeed(log: readonly [number, number][], year: number, speed: number): [number, number][] {
  const last = log.at(-1);
  if (last && last[1] === speed) return [...log];
  const kept = last && last[0] === year ? log.slice(0, -1) : [...log];
  if (kept.at(-1)?.[1] === speed) return kept;
  return [...kept, [year, speed] as [number, number]].slice(-MOST_SPEEDS);
}

/** 0026: the speed the watcher ran at in this year, or null before the first change in the log. */
export function speedAt(log: readonly [number, number][], year: number): number | null {
  let speed: number | null = null;
  for (const [at, value] of log) {
    if (at > year) break;
    speed = value;
  }
  return speed;
}

const KEY = "god-saves";
const LOAD_KEY = "god-load";
const MOST = 20;
const ZERO = -3000;

export type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function readSaves(shelf: Shelf): Save[] {
  try {
    const list = JSON.parse(shelf.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(list) ? list.filter(isSave) : [];
  } catch {
    return [];
  }
}

/** Puts a save in its place, newest first, and drops the oldest ones past the limit. */
export function keepSave(shelf: Shelf, save: Save): void {
  const list = [save, ...readSaves(shelf).filter((one) => one.id !== save.id)].slice(0, MOST);
  write(shelf, KEY, JSON.stringify(list));
}

export function dropSave(shelf: Shelf, id: number): void {
  write(shelf, KEY, JSON.stringify(readSaves(shelf).filter((one) => one.id !== id)));
}

export function nextId(saves: readonly Save[]): number {
  return 1 + Math.max(0, ...saves.map((save) => save.id));
}

/** Leaves a game for the page to load after it opens again. */
export function askToLoad(shelf: Shelf, save: Save): void {
  write(shelf, LOAD_KEY, JSON.stringify(save));
}

export function takeLoad(shelf: Shelf): Save | null {
  try {
    const save = JSON.parse(shelf.getItem(LOAD_KEY) ?? "null") as unknown;
    shelf.removeItem(LOAD_KEY);
    return isSave(save) ? save : null;
  } catch {
    return null;
  }
}

/** The same game at the start of an earlier round, with the choices of that year still open. */
export function branchAt(save: Save, round: number, id: number): Save {
  const at = save.rounds[round];
  if (!at) return { ...save, id, from: save.id };
  const acts = save.acts.slice(0, at.acts).filter((act) => act.kind === 0 || act.year < at.year);
  return { ...save, id, from: save.id, year: at.year, acts, rounds: save.rounds.slice(0, round) };
}

/** A short text that holds the whole game, to share or keep somewhere else. */
export function toCode(save: Pick<Save, "seed" | "year" | "acts" | "settings">): string {
  const n = (value: number) => value.toString(36);
  let last = ZERO;
  const acts = save.acts.map((act) => {
    const gap = act.year - last;
    last = act.year;
    return [gap, act.kind, act.target, act.choice].map(n).join(".");
  });
  const settings = save.settings ? settingsToken(save.settings) : null;
  return [`G${CONTRACT_VERSION}`, n(save.seed), n(save.year - ZERO), ...(settings ? [settings] : []), ...acts].join("-");
}

/** Codes from contract 4 have no settings and still load. */
const OLDEST_CODE = 4;

export function fromCode(code: string): Pick<Save, "seed" | "year" | "acts" | "settings"> | null {
  const [head, seed, year, ...rest] = code.trim().split("-");
  const version = /^G(\d+)$/.exec(head ?? "")?.[1];
  if (version === undefined || Number(version) < OLDEST_CODE || Number(version) > CONTRACT_VERSION) return null;
  const settings = rest[0] !== undefined && rest[0].startsWith("w.") ? settingsFromToken(rest.shift()!) : undefined;
  if (settings === null) return null;
  const read = (text: string | undefined) => (text !== undefined && /^[0-9a-z]{1,7}$/.test(text) ? Number.parseInt(text, 36) : Number.NaN);
  const start = read(seed);
  const end = read(year) + ZERO;
  let last = ZERO;
  const acts: PastAct[] = [];
  for (const one of rest) {
    const [gap, kind, target, choice] = one.split(".").map(read);
    last += gap ?? Number.NaN;
    acts.push({ year: last, kind: kind ?? Number.NaN, target: target ?? Number.NaN, choice: choice ?? Number.NaN });
  }
  const save = { seed: start, year: end, acts, ...(settings ? { settings } : {}) };
  return rest.length > 0 && isGame(save) ? save : null;
}

function isGame(value: Partial<Save>): boolean {
  const whole = (n: unknown, low: number, high: number) => Number.isInteger(n) && (n as number) >= low && (n as number) <= high;
  if (!whole(value.seed, 0, 0xffff_ffff) || !whole(value.year, ZERO, 20_000) || !Array.isArray(value.acts) || value.acts[0]?.kind !== 0) return false;
  let last = ZERO;
  return value.acts.every((act) => {
    const fits = whole(act.year, last, value.year!) && whole(act.kind, 0, 255) && whole(act.target, 0, 0xffff_ffff) && whole(act.choice, 0, 0xffff_ffff);
    last = act.year;
    return fits;
  });
}

function isSave(value: unknown): value is Save {
  const save = value as Save | null;
  return typeof save === "object" && save !== null && Number.isInteger(save.id) && typeof save.god === "string" && Array.isArray(save.rounds) && isGame(save);
}

function write(shelf: Shelf, key: string, text: string): void {
  try {
    shelf.setItem(key, text);
  } catch {
    // Without storage the game still runs, it only cannot be saved.
  }
}

/** 1169: the text of a save file: a small JSON object around the game code, readable by people too. */
export function saveFileText(save: Pick<Save, "seed" | "year" | "acts" | "settings" | "world" | "god" | "speeds">): string {
  const speeds = save.speeds && save.speeds.length > 0 ? { speeds: save.speeds } : {};
  return `${JSON.stringify({ kind: "worldsim-save", world: save.world, god: save.god, year: save.year, code: toCode(save), ...speeds }, null, 2)}\n`;
}

/** 0026: a speed log read from a file, keeping only well-formed pairs in year order. */
function cleanSpeeds(value: unknown): [number, number][] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: [number, number][] = [];
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const [year, speed] = pair as unknown[];
    if (typeof year !== "number" || typeof speed !== "number" || !Number.isFinite(year) || !Number.isFinite(speed) || speed < 0) continue;
    if (out.length > 0 && year < out.at(-1)![0]) continue;
    out.push([year, speed]);
  }
  return out.slice(-MOST_SPEEDS);
}

/** 1169: a file name for a save, from its god and year, safe on every system. */
export function saveFileName(save: Pick<Save, "god" | "year">): string {
  const words = save.god.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "game";
  return `worldsim-${words}-${save.year}.json`;
}

/** 1170: reads a dropped save file, or a file holding a bare game code. Null when it is neither. */
export function readSaveFile(text: string): (Pick<Save, "seed" | "year" | "acts" | "settings"> & { world?: string; god?: string; speeds?: [number, number][] }) | null {
  try {
    const data = JSON.parse(text) as { kind?: unknown; code?: unknown; world?: unknown; god?: unknown; speeds?: unknown };
    if (data && data.kind === "worldsim-save" && typeof data.code === "string") {
      const read = fromCode(data.code);
      if (!read) return null;
      const speeds = cleanSpeeds(data.speeds);
      return {
        ...read,
        ...(typeof data.world === "string" ? { world: data.world } : {}),
        ...(typeof data.god === "string" ? { god: data.god } : {}),
        ...(speeds && speeds.length > 0 ? { speeds } : {}),
      };
    }
    return null;
  } catch {
    return fromCode(text);
  }
}

/** 1159: a game with acts is saved again every this many years, so a closed tab loses little. */
export const AUTOSAVE_YEARS = 50;
export const autosaveDue = (lastSaved: number, year: number): boolean => year - lastSaved >= AUTOSAVE_YEARS;
