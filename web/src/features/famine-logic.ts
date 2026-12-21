import type { HistoryEvent } from "../contract";

/** 0994: a wilted wheat stalk, 6x8. 4 sand, 8 dark earth, 3 stone. */
export const WILTED = ["......", "..44..", ".4..4.", "....4.", "...4..", "..8...", "..8...", ".888.."];

/** Years a famine marker stays on the map. */
export const FAMINE_YEARS = 15;

const COLLAPSE = 4;
const HUNGER = /famine|went hungry|starv/i;

/** Whether an event tells of a famine. */
export function isFamine(event: Pick<HistoryEvent, "type" | "text">): boolean {
  return event.type === COLLAPSE && HUNGER.test(event.text);
}

/** Regions with a famine in the last `FAMINE_YEARS` years, newest first, one marker each. */
export function famineRegions(events: readonly Pick<HistoryEvent, "type" | "text" | "year" | "region">[], year: number): number[] {
  const out: number[] = [];
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i]!;
    if (event.year > year) continue;
    if (year - event.year >= FAMINE_YEARS) break;
    if (event.region && isFamine(event) && !out.includes(event.region)) out.push(event.region);
  }
  return out;
}
