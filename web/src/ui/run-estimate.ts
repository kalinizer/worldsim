import type { Speed } from "../contract";

/** 0027: years from the start until the first realm reaches each age, typical of the default
 * settings. Read from the chronicles of seeds 1, 3, 7 and 42 (Dec 2026) and rounded; a world can
 * run a few centuries either side. */
export const TYPICAL_YEARS: readonly { age: string; years: number }[] = [
  { age: "Ancient Age", years: 1_350 },
  { age: "Medieval Age", years: 3_280 },
  { age: "Age of Sail", years: 4_300 },
  { age: "Industrial Age", years: 4_750 },
  { age: "Modern Age", years: 4_920 },
  { age: "Information Age", years: 5_020 },
  { age: "Space Age", years: 5_080 },
];

/** A length of watching in plain words: "about 11 minutes", "about 2 hours". */
export function watchTime(seconds: number): string {
  if (seconds < 90) return `about ${Math.max(1, Math.round(seconds))} seconds`;
  const minutes = seconds / 60;
  if (minutes < 90) return `about ${Math.round(minutes)} minutes`;
  const hours = minutes / 60;
  return `about ${hours < 10 ? Math.round(hours * 2) / 2 : Math.round(hours)} hours`;
}

/** How long a typical world takes to reach the Medieval and Space ages at a speed, in a sentence. */
export function runEstimate(speed: Speed, name: string): string {
  if (speed <= 0) return "";
  const at = (age: string) => TYPICAL_YEARS.find((t) => t.age === age)!.years / speed;
  return `At ${name} speed a typical world reaches the Medieval Age in ${watchTime(at("Medieval Age"))} and the Space Age in ${watchTime(at("Space Age"))}.`;
}
