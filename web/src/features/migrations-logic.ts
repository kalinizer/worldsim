import type { HistoryEvent } from "../contract";

/** Years a migration stream stays on the map. */
export const STREAM_YEARS = 12;
/** Dots in one stream. */
export const STREAM_DOTS = 9;
/** Seconds for one dot to walk the whole way. */
export const STREAM_SECONDS = 6;

const CULTURE = 7;
// Every migration line in folk.rs names where the people left and where they went.
const MOVED = /\b(drove|sent|led|left|fled|moved on|resettled|marched|settled|set out|went|migration|abandoned)\b/;

export interface Stream {
  id: number;
  year: number;
  from: number;
  to: number;
  /** The people's name, from between the asterisks. */
  folk: string;
}

/** Region ids by name, longest names first, so "New Ash" wins over "Ash". */
export function regionIndex(regions: readonly { id: number; name: string }[]): { id: number; name: string }[] {
  return [...regions].filter((r) => r.name.length > 0).sort((a, b) => b.name.length - a.name.length);
}

/** The migration an event tells of, or null: the source is the event's region, the goal the other region named last. */
export function migrationOf(event: Pick<HistoryEvent, "id" | "year" | "type" | "region" | "text">, index: readonly { id: number; name: string }[]): Stream | null {
  if (event.type !== CULTURE || !event.region || !MOVED.test(event.text)) return null;
  const folk = /\*([^*]+)\*/.exec(event.text)?.[1];
  if (!folk) return null;
  let to = 0;
  let at = -1;
  const taken: [number, number][] = [];
  for (const { id, name } of index) {
    let from = event.text.lastIndexOf(name);
    // A shorter name inside a longer one already found does not count.
    while (from >= 0 && taken.some(([a, b]) => from >= a && from < b)) from = event.text.lastIndexOf(name, from - 1);
    if (from < 0) continue;
    taken.push([from, from + name.length]);
    if (id !== event.region && from > at) {
      at = from;
      to = id;
    }
  }
  return to ? { id: event.id, year: event.year, from: event.region, to, folk } : null;
}

/** Migrations of the last `STREAM_YEARS` years before `year`, newest first. */
export function recentStreams(events: readonly Pick<HistoryEvent, "id" | "year" | "type" | "region" | "text">[], year: number, index: readonly { id: number; name: string }[], years = STREAM_YEARS): Stream[] {
  const out: Stream[] = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!;
    if (event.year > year) continue;
    if (year - event.year >= years) break;
    const stream = migrationOf(event, index);
    if (stream) out.push(stream);
  }
  return out;
}

/** Where dot `n` of a stream is at `seconds`: a point between the two places, the short way round a map `width` wide. */
export function dotAt(from: { x: number; y: number }, to: { x: number; y: number }, n: number, seconds: number, width: number): { x: number; y: number } {
  let dx = to.x - from.x;
  if (Math.abs(dx) > width / 2) dx -= Math.sign(dx) * width;
  const t = (n / STREAM_DOTS + seconds / STREAM_SECONDS) % 1;
  // A gentle bow, so streams that cross do not lie on one line.
  const bow = Math.sin(t * Math.PI) * 0.08;
  const x = from.x + dx * t - (to.y - from.y) * bow;
  const y = from.y + (to.y - from.y) * t + dx * bow;
  return { x: ((x % width) + width) % width, y };
}

/** How strong a stream looks, fading over its years. */
export const streamAlpha = (age: number): number => Math.max(0, 1 - age / STREAM_YEARS) * 0.9;
