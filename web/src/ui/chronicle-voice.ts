/** 0838: who keeps the record, by the furthest age the world had reached: the voice each century of
 * the chronicle is written in, shown under its heading. */
export const VOICES = [
  "as the elders tell it",
  "from the annals of the scribes",
  "from the monks' chronicles",
  "from ships' logs and letters",
  "from the newspapers",
  "from the wire services",
  "from the world's feeds",
  "from the archives of many worlds",
] as const;

/** The voice for a century, from the furthest age reached by the stat line nearest its start. */
export function voiceOf(stats: readonly { year: number; furthestAge: number }[], centuryStart: number): string {
  let age = 0;
  for (const stat of stats) {
    if (stat.year > centuryStart) break;
    age = stat.furthestAge;
  }
  return VOICES[Math.max(0, Math.min(VOICES.length - 1, age))]!;
}

/** The first year of a century as `centuryOf` numbers it: 1 is 1 to 100 CE, -1 is 100 to 1 BCE. */
export function centuryStart(century: number): number {
  return century > 0 ? (century - 1) * 100 + 1 : 1 + century * 100;
}
