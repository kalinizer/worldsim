import { wordsSeed } from "./seed-words";

export const DEFAULT_SEED = 42;

/** A whole number from 0 to 4,294,967,295, or the same seed as four words, or null. */
export function parseSeed(text: string): number | null {
  const seed = Number(text);
  if (/^\d{1,10}$/.test(text)) return seed <= 0xffff_ffff ? seed : null;
  return wordsSeed(text);
}

/** Reads `?seed=` from the address and ignores anything that is not a valid seed. */
export function readSeed(search: string): number {
  return parseSeed(new URLSearchParams(search).get("seed") ?? "") ?? DEFAULT_SEED;
}

/** A fresh history seed for a new run: the same map plays out another way each time. Not part of
 * the simulation, so it may come from the browser's random numbers. */
export function freshHistorySeed(random: (into: Uint32Array<ArrayBuffer>) => void = (into) => void crypto.getRandomValues(into)): number {
  const into = new Uint32Array(1);
  random(into);
  return into[0]!;
}

/** Map and history seed in a few words, for the world badge and exports. */
export function seedsText(seed: number, history: number | undefined): string {
  return history === undefined || history === seed ? `Seed ${seed}` : `Seed ${seed}, history ${history}`;
}
