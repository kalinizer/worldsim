export const DEFAULT_SEED = 42;

/** Reads `?seed=` from the address. Anything but a whole number from 0 to 4,294,967,295 is ignored. */
export function readSeed(search: string): number {
  const text = new URLSearchParams(search).get("seed") ?? "";
  const seed = Number(text);
  return /^\d{1,10}$/.test(text) && seed <= 0xffff_ffff ? seed : DEFAULT_SEED;
}
