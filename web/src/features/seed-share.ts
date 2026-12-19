import type { WorldSettings } from "../contract";
import { parseSeed } from "../seed";
import { LIMITS, cleanSettings, readSettings, settingsFromToken, settingsSearch, settingsToken } from "../settings";

/** A world at the start: the seed it comes from and the settings that shape it. */
export interface SharedWorld {
  seed: number;
  settings: WorldSettings;
}

const MOST_SEED = 0xffff_ffff;
const CODE = /^W([0-9a-z]{1,7})(?:-(.+))?$/;
const SETTING_NAMES = Object.keys(LIMITS);

function isValidSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed <= MOST_SEED;
}

/** A short code for a world, such as `W16` or `W16-w.400.2.50..70`. Null for an invalid seed. */
export function encodeSeedShare(seed: number, settings: WorldSettings = {}): string | null {
  if (!isValidSeed(seed)) return null;
  const token = settingsToken(cleanSettings(settings));
  return token ? `W${seed.toString(36)}-${token}` : `W${seed.toString(36)}`;
}

/** The world in a short code, or null if the text is not one. */
export function decodeSeedShare(code: string): SharedWorld | null {
  const match = CODE.exec(code.trim());
  if (!match) return null;
  const seedText = match[1]!;
  const seed = Number.parseInt(seedText, 36);
  // Only the canonical spelling is a code, so one world always has one code.
  if (!isValidSeed(seed) || seed.toString(36) !== seedText) return null;
  const token = match[2];
  if (token === undefined) return { seed, settings: {} };
  const settings = settingsFromToken(token);
  return settings === null ? null : { seed, settings };
}

/** The address part for a world in the form the page already reads at startup, such as `?seed=42&land=0.4`. */
export function seedShareSearch(seed: number, settings: WorldSettings = {}): string | null {
  if (!isValidSeed(seed)) return null;
  return `?seed=${seed}${settingsSearch(cleanSettings(settings))}`;
}

/** A link to a world, based on a page address or path. Other query values and the hash are kept. */
export function seedShareLink(seed: number, settings: WorldSettings = {}, base = ""): string | null {
  const search = seedShareSearch(seed, settings);
  if (search === null) return null;
  const hashAt = base.indexOf("#");
  const hash = hashAt >= 0 ? base.slice(hashAt) : "";
  const beforeHash = hashAt >= 0 ? base.slice(0, hashAt) : base;
  const queryAt = beforeHash.indexOf("?");
  const path = queryAt >= 0 ? beforeHash.slice(0, queryAt) : beforeHash;
  const kept = new URLSearchParams(queryAt >= 0 ? beforeHash.slice(queryAt + 1) : "");
  kept.delete("seed");
  for (const name of SETTING_NAMES) kept.delete(name);
  const other = kept.toString();
  const query = other ? `?${other}&${search.slice(1)}` : search;
  return `${path}${query}${hash}`;
}

/** Reads a world from `?seed=` and the setting names, or null when there is no valid seed. */
export function readSeedShare(search: string): SharedWorld | null {
  const text = new URLSearchParams(search).get("seed");
  if (text === null) return null;
  const seed = parseSeed(text);
  return seed === null ? null : { seed, settings: readSettings(search) };
}
