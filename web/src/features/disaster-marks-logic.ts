import type { HistoryEvent } from "../contract";

/** Years a disaster mark stays on the map, fading all the while. */
export const MARK_YEARS = 25;

const DISASTER = 6;
export type MarkKind = "quake" | "fire" | "flood" | "storm";

// "ash" is matched in lower case only, so a place called Ash is not taken for a volcano.
const KINDS: readonly [MarkKind, (text: string) => boolean][] = [
  ["fire", (t) => /erupt|volcano|burned its slopes|great fire|wildfire|timber streets|burned for three days/i.test(t) || /[Ff]ire and ash|ash fell|in ash\b/.test(t)],
  ["quake", (t) => /quake|shak|ground split/i.test(t)],
  ["flood", (t) => /flood|wave|drown/i.test(t)],
  ["storm", (t) => /storm|hurricane|typhoon|cyclone/i.test(t)],
];

/** 0771: the kind of mark a disaster leaves, or null for ones with no mark of their own. */
export function markKind(event: Pick<HistoryEvent, "type" | "text">): MarkKind | null {
  if (event.type !== DISASTER) return null;
  return KINDS.find(([, test]) => test(event.text))?.[0] ?? null;
}

/** Marks to show in `year`: one per region, the newest, with how strongly it shows (1 new, 0 gone). */
export function disasterMarks(events: readonly Pick<HistoryEvent, "type" | "text" | "year" | "region">[], year: number): { region: number; kind: MarkKind; alpha: number }[] {
  const out: { region: number; kind: MarkKind; alpha: number }[] = [];
  const seen = new Set<number>();
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.year > year) continue;
    if (year - e.year >= MARK_YEARS) break;
    if (!e.region || seen.has(e.region)) continue;
    const kind = markKind(e);
    if (!kind) continue;
    seen.add(e.region);
    out.push({ region: e.region, kind, alpha: Math.max(0.15, 1 - (year - e.year) / MARK_YEARS) });
  }
  return out;
}

/** 7x7 marks, in sprites/paint.ts colors: 1 ink, 3 stone, 4 sand, d ember red, e river blue. */
export const MARK_GRIDS: Readonly<Record<MarkKind, readonly string[]>> = {
  quake: ["...1...", "...11..", "..11...", "...11..", "....1..", "...11..", "...1..."],
  fire: ["...d...", "..ddd..", ".dd4dd.", ".d444d.", "..333..", ".33333.", "3333333"],
  flood: [".......", "..e....", ".e.e..e", "e...ee.", "..e....", ".e.e..e", "e...ee."],
  storm: ["..111..", ".1...1.", "1..1..1", "1.1.1.1", "1..1..1", ".1...1.", "..111.."],
};
