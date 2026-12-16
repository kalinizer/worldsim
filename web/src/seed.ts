export const DEFAULT_SEED = 42;

/** A whole number from 0 to 4,294,967,295, or null. */
export function parseSeed(text: string): number | null {
  const seed = Number(text);
  return /^\d{1,10}$/.test(text) && seed <= 0xffff_ffff ? seed : null;
}

/** Reads `?seed=` from the address and ignores anything that is not a valid seed. */
export function readSeed(search: string): number {
  return parseSeed(new URLSearchParams(search).get("seed") ?? "") ?? DEFAULT_SEED;
}
