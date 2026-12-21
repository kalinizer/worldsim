import type { HistoryEvent } from "../contract";

/** Statuses as in `RELATIONS`: 0 neutral, 1 trade, 2 allied, 3 rival, 4 at war. */
export interface RelationSpan {
  from: number;
  to: number;
  status: number;
}

const WAR = 0;
const DIPLOMACY = 2;
// The war end lines in war.rs always give one of these reasons, whatever the age's wording.
const WAR_OVER = /victor kept|neither side could win/;
const ALLIED = /alliance/i;
const UNDONE = /came undone|broke|ended/i;
const TRADE = /trade pact/i;

/**
 * 0719: what two realms were to each other over time, read from the events they share: wars from the first
 * shot to the peace, alliances and trade pacts from the oath until they come undone. Starts at their first
 * shared event and ends at `now`; spans of plain neighborliness fill the gaps.
 */
export function relationHistory(events: readonly Pick<HistoryEvent, "year" | "type" | "civs" | "text" | "why">[], a: number, b: number, now: number): RelationSpan[] {
  const spans: RelationSpan[] = [];
  let status = -1;
  let since = 0;
  const change = (year: number, next: number) => {
    if (status === -1) [status, since] = [next, year];
    if (next === status) return;
    if (year > since) spans.push({ from: since, to: year, status });
    [status, since] = [next, year];
  };
  for (const e of events) {
    if (e.year > now || !e.civs.includes(a) || !e.civs.includes(b)) continue;
    if (e.type === WAR) change(e.year, WAR_OVER.test(e.why ?? "") ? 0 : 4);
    else if (e.type === DIPLOMACY) {
      if (ALLIED.test(e.text)) change(e.year, UNDONE.test(e.text) ? 0 : 2);
      else if (TRADE.test(e.text)) change(e.year, status === 2 ? 2 : 1);
      else change(e.year, status === -1 ? 0 : status);
    }
  }
  if (status !== -1 && now > since) spans.push({ from: since, to: now, status });
  return spans;
}

/** Each span's share of the whole, in percent, for drawing a strip. */
export function spanShares(spans: readonly RelationSpan[]): number[] {
  const total = spans.reduce((sum, s) => sum + (s.to - s.from), 0);
  return total > 0 ? spans.map((s) => ((s.to - s.from) * 100) / total) : [];
}
