import type { WorldSettings } from "./contract";

/** The ends and step of each setting. Land and continents also have "what the seed gives". */
export const LIMITS = {
  land: { min: 0.2, max: 0.6, step: 0.01 },
  continents: { min: 1, max: 8, step: 1 },
  temperature: { min: -1, max: 1, step: 0.05 },
  rain: { min: -1, max: 1, step: 0.05 },
  age: { min: 0, max: 1, step: 0.05 },
  disasters: { min: 0.25, max: 3, step: 0.25 },
  plagues: { min: 0.25, max: 3, step: 0.25 },
  discovery: { min: 0.5, max: 2, step: 0.1 },
  tribes: { min: 8, max: 60, step: 1 },
} as const;

export type SettingName = keyof typeof LIMITS;
const NAMES = Object.keys(LIMITS) as SettingName[];
/** What the core uses when a setting is missing. Land and continents have none: the seed decides. */
export const DEFAULTS = { temperature: 0, rain: 0, age: 0.5, disasters: 1, plagues: 1, discovery: 1, tribes: 34 } as const;
/** 1090, 1091, 1093: the sliders that tune history rather than the map. */
const TUNING = ["disasters", "plagues", "discovery", "tribes"] as const;

function clamp(name: SettingName, value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const { min, max, step } = LIMITS[name];
  const fitted = Math.min(max, Math.max(min, value));
  return Number((Math.round(fitted / step) * step).toFixed(2));
}

/** A history seed: a whole number from 0 to 4,294,967,295, or undefined. */
function historySeed(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff ? value : undefined;
}

/** Keeps the known settings that differ from the default, pulled into range. */
export function cleanSettings(raw: Partial<Record<SettingName | "history", unknown>>): WorldSettings {
  const clean: WorldSettings = {};
  const history = historySeed(raw.history);
  if (history !== undefined) clean.history = history;
  for (const name of NAMES) {
    const value = clamp(name, raw[name]);
    if (value === undefined || value === (DEFAULTS as Partial<Record<SettingName, number>>)[name]) continue;
    clean[name] = value;
  }
  return clean;
}

/** Reads `land`, `continents`, `temperature`, `rain` and `age` from the address. */
export function readSettings(search: string): WorldSettings {
  const params = new URLSearchParams(search);
  const raw: Partial<Record<SettingName | "history", unknown>> = {};
  for (const name of [...NAMES, "history"] as const) {
    const text = params.get(name);
    if (text !== null && text.trim() !== "") raw[name] = Number(text);
  }
  return cleanSettings(raw);
}

/** The address part for these settings, such as `&land=0.4`. Empty for the defaults. */
export function settingsSearch(settings: WorldSettings): string {
  return [...NAMES, "history" as const]
    .filter((name) => settings[name] !== undefined)
    .map((name) => `&${name}=${settings[name]}`)
    .join("");
}

export function isPlain(settings: WorldSettings): boolean {
  return NAMES.every((name) => settings[name] === undefined) && settings.history === undefined;
}

/** The settings of the world on screen, so saves and share codes can carry them. */
let requested: WorldSettings = {};
export function setRequested(settings: WorldSettings): void {
  requested = settings;
}
export function getRequested(): WorldSettings {
  return requested;
}

/** A piece of a game code that holds the settings, such as `w.400.2.50..70`. Null for the defaults. */
export function settingsToken(settings: WorldSettings): string | null {
  if (isPlain(settings)) return null;
  const whole = (name: SettingName, scale: number, shift: number) =>
    settings[name] === undefined ? "" : String(Math.round(settings[name]! * scale) + shift);
  const parts = ["w", whole("land", 1000, 0), whole("continents", 1, 0), whole("temperature", 100, 100), whole("rain", 100, 100), whole("age", 100, 0)];
  // A seventh piece, the history seed in base 36, only when there is one. Older codes have six.
  const tuned = TUNING.some((name) => settings[name] !== undefined);
  if (settings.history !== undefined || tuned) parts.push(settings.history?.toString(36) ?? "");
  // 1090, 1091, 1093: pieces eight to ten, the history sliders in hundredths, and 1087 the
  // eleventh, the starting tribes, only when one is moved.
  if (tuned) for (const name of TUNING) parts.push(whole(name, name === "tribes" ? 1 : 100, 0));
  return parts.join(".");
}

/** The settings in a code piece, or null if the piece is not one. */
export function settingsFromToken(token: string): WorldSettings | null {
  const parts = token.split(".");
  if (![6, 7, 10, 11].includes(parts.length) || parts[0] !== "w" || !parts.slice(1, 6).every((part) => /^\d{0,4}$/.test(part))) return null;
  if (parts.length === 7 && !/^[0-9a-z]{1,7}$/.test(parts[6]!)) return null;
  if (parts.length >= 10 && (!/^[0-9a-z]{0,7}$/.test(parts[6]!) || !parts.slice(7).every((part) => /^\d{0,3}$/.test(part)))) return null;
  const read = (index: number, scale: number, shift: number) => (parts[index] ? (Number(parts[index]) - shift) / scale : undefined);
  return cleanSettings({
    land: read(1, 1000, 0),
    continents: read(2, 1, 0),
    temperature: read(3, 100, 100),
    rain: read(4, 100, 100),
    age: read(5, 100, 0),
    history: parts[6] ? Number.parseInt(parts[6], 36) : undefined,
    disasters: read(7, 100, 0),
    plagues: read(8, 100, 0),
    discovery: read(9, 100, 0),
    tribes: read(10, 1, 0),
  });
}
