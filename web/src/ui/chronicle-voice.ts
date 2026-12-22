import { yearOffset } from "../year";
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
  return (century > 0 ? (century - 1) * 100 + 1 : 1 + century * 100) + yearOffset();
}

/** 0875: what a century's events felt like to those who wrote them down. */
export interface Tally {
  golden: number;
  falls: number;
  wars: number;
  total: number;
}

export const emptyTally = (): Tally => ({ golden: 0, falls: 0, wars: 0, total: 0 });

const WAR = 0;
const COLLAPSE = 4;

export function tallyEvent(t: Tally, event: { type: number; major: boolean; text: string }): void {
  t.total++;
  if (/golden age/i.test(event.text)) t.golden++;
  if (event.type === COLLAPSE && event.major) t.falls++;
  if (event.type === WAR && event.major) t.wars++;
}

/** 0875: the tone a century's record is written in: proud in golden ages, bitter in decline,
 * anxious in wartime, or null for an ordinary century. */
export function toneOf(t: Tally): string | null {
  if (t.total < 5) return null;
  if (t.golden >= 2 && t.golden > t.falls) return "in a proud hand";
  if (t.falls >= 3 && t.falls > t.golden * 2) return "in a bitter hand";
  if (t.wars >= 4) return "in an anxious hand";
  return null;
}

/** The voice line under a century heading, with its tone when it has one. */
export const voiceLine = (voice: string, t: Tally): string => {
  const tone = toneOf(t);
  return tone ? `${voice}, ${tone}` : voice;
};

/** 1070: once the record comes from newspapers or the wires, a major event gets a headline over it. */
const HEADLINE_VOICES: ReadonlySet<string> = new Set(["from the newspapers", "from the wire services"]);

const HEADLINES: Readonly<Record<number, (realm: string) => string>> = {
  0: (r) => `War! ${r} under arms`,
  1: (r) => `A new nation: ${r}`,
  2: (r) => `Treaty news from ${r}`,
  3: (r) => `Breakthrough in ${r}`,
  4: (r) => `${r} falls`,
  5: (r) => `Faith and fury in ${r}`,
  6: (r) => `Disaster strikes ${r}`,
  7: (r) => `The talk of ${r}`,
  8: (r) => `Markets shaken in ${r}`,
  9: (r) => `Upheaval in ${r}`,
  10: (r) => `${r} reaches new shores`,
};

/** The headline over an event, or null when the century's record is older than the newspapers or the event is minor. */
export function headlineOf(voice: string, event: { type: number; major: boolean; text: string }): string | null {
  if (!event.major || ![...HEADLINE_VOICES].some((v) => voice.startsWith(v))) return null;
  const realm = /\*([^*]+)\*/.exec(event.text)?.[1];
  const make = HEADLINES[event.type];
  return realm && make ? make(realm).toUpperCase() : null;
}
