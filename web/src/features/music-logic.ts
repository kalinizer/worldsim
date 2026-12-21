// What the music listens to: the state of the world in, a mood and an age out. No audio here.

import type { Stat } from "../contract";
import { type Mood } from "./music-score";

export const VOLUME_KEY = "world-history.music-volume";
export const DEFAULT_VOLUME = 0.7;
/** Event type code for a disaster, from docs/contracts.md. */
export const DISASTER = 6;
/** Event types for a collapse and for religion, in the contract's order. */
export const COLLAPSE = 4;
export const RELIGION = 5;
/** Seconds of silence after a great collapse (1023). */
export const HUSH_SECONDS = 4;
/** Years a disaster darkens the music. */
export const DISASTER_YEARS = 15;
/** Seconds hidden before the sound stops. */
export const HIDDEN_SECONDS = 30;

/** The mood from the latest decade of statistics, any golden realm and the year of the last disaster. */
export function moodOf(stat: Pick<Stat, "wars" | "civs"> | undefined, golden: boolean, year: number, lastDisaster: number | null): Mood {
  const war = stat && stat.civs > 0 ? Math.min(1, (2 * stat.wars) / stat.civs) : 0;
  return { war, golden, disaster: lastDisaster !== null && year - lastDisaster <= DISASTER_YEARS && year >= lastDisaster };
}

/** The age to play: the furthest any realm has reached, within the eight ages. */
export function ageOf(furthest: number): number {
  return Math.max(0, Math.min(7, Math.floor(furthest)));
}

export function clampVolume(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : DEFAULT_VOLUME;
}

/** Reads the saved volume. Storage may be blocked or hold rubbish. */
export function loadVolume(storage?: Pick<Storage, "getItem">): number {
  try {
    const raw = (storage ?? localStorage).getItem(VOLUME_KEY);
    return raw === null ? DEFAULT_VOLUME : clampVolume(Number(raw));
  } catch {
    return DEFAULT_VOLUME;
  }
}

export function saveVolume(volume: number, storage?: Pick<Storage, "setItem">): void {
  try {
    (storage ?? localStorage).setItem(VOLUME_KEY, String(clampVolume(volume)));
  } catch {
    // The volume is simply not remembered.
  }
}
