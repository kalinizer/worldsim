import type { Civ, Settlement, Stat } from "../contract";
import { centuryOf } from "../year";
import { AGES } from "../ui/text";

/** Pure helpers for the graphs: scales, ticks, paths and the numbers behind the key figures. */

export interface Ticks {
  min: number;
  max: number;
  ticks: number[];
}

function niceNumber(range: number, round: boolean): number {
  const exponent = Math.floor(Math.log10(range));
  const fraction = range / 10 ** exponent;
  const nice = round ? (fraction < 1.5 ? 1 : fraction < 3 ? 2 : fraction < 7 ? 5 : 10) : fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * 10 ** exponent;
}

/** Round numbers that cover min to max, about `count` of them. A flat range grows to start at zero. */
export function niceTicks(min: number, max: number, count = 4): Ticks {
  let lo = Number.isFinite(min) ? min : 0;
  let hi = Number.isFinite(max) ? max : lo;
  if (hi <= lo) {
    hi = lo > 0 ? lo : lo < 0 ? 0 : 1;
    lo = lo > 0 ? 0 : lo;
  }
  const step = niceNumber(niceNumber(hi - lo, false) / Math.max(1, count - 1), true);
  const first = Math.floor(lo / step + 1e-9) * step;
  const last = Math.ceil(hi / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let i = 0; first + i * step <= last + step / 1e6; i++) ticks.push(Number((first + i * step).toPrecision(12)));
  return { min: ticks[0] ?? 0, max: ticks[ticks.length - 1] ?? 1, ticks };
}

/** Powers of ten around min to max, at most five of them. */
export function logTicks(min: number, max: number): Ticks {
  const low = Math.floor(Math.log10(Math.max(min, 1e-9)));
  let high = Math.ceil(Math.log10(Math.max(max, 1e-9)));
  if (high <= low) high = low + 1;
  const step = Math.ceil((high - low) / 4);
  high = low + Math.ceil((high - low) / step) * step;
  const ticks: number[] = [];
  for (let e = low; e <= high; e += step) ticks.push(10 ** e);
  return { min: ticks[0] ?? 1, max: ticks[ticks.length - 1] ?? 10, ticks };
}

/** A log scale only when the range is over 50 times, and never with zero or less. */
export function useLog(min: number, max: number): boolean {
  return min > 0 && max / min > 50;
}

export type Scale = (value: number) => number;

export function linearScale(d0: number, d1: number, r0: number, r1: number): Scale {
  const span = d1 - d0;
  return (value) => (span === 0 ? (r0 + r1) / 2 : r0 + ((value - d0) / span) * (r1 - r0));
}

export function logScale(d0: number, d1: number, r0: number, r1: number): Scale {
  const inner = linearScale(Math.log10(d0), Math.log10(d1), r0, r1);
  return (value) => inner(Math.log10(Math.max(value, 1e-9)));
}

function num(value: number): string {
  return String(Math.round(value * 10) / 10);
}

/** An SVG path through n points. NaN in y breaks the line. One point gives a dot (with round caps), none gives "". */
export function linePath(n: number, x: (i: number) => number, y: (i: number) => number): string {
  const out: string[] = [];
  let points = 0;
  const close = (): void => {
    if (points === 1) out.push("h0");
    points = 0;
  };
  for (let i = 0; i < n; i++) {
    const py = y(i);
    if (Number.isNaN(py)) {
      close();
      continue;
    }
    out.push(`${points === 0 ? "M" : "L"}${num(x(i))} ${num(py)}`);
    points++;
  }
  close();
  return out.join("");
}

/** The area between two lines, as one closed shape. */
export function areaPath(n: number, x: (i: number) => number, top: (i: number) => number, bottom: (i: number) => number): string {
  if (n === 0) return "";
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(`${i === 0 ? "M" : "L"}${num(x(i))} ${num(top(i))}`);
  for (let i = n - 1; i >= 0; i--) out.push(`L${num(x(i))} ${num(bottom(i))}`);
  return `${out.join("")}Z`;
}

export interface CenturyWars {
  century: number;
  /** First and last year of the century, as years (1 CE starts the 1st century, 1 BCE ends the 1st BCE). */
  start: number;
  end: number;
  total: number;
}

export function centuryStart(century: number): number {
  return century > 0 ? (century - 1) * 100 + 1 : century * 100 + 1;
}

/** Wars going on, read once per decade, added up per century. Oldest first, with no gaps in between. */
export function warsPerCentury(stats: readonly Stat[]): CenturyWars[] {
  const out: CenturyWars[] = [];
  const first = stats[0];
  const last = stats[stats.length - 1];
  if (!first || !last) return out;
  const totals = new Map<number, number>();
  for (const stat of stats) {
    const century = centuryOf(stat.year);
    totals.set(century, (totals.get(century) ?? 0) + stat.wars);
  }
  let century = centuryOf(first.year);
  const end = centuryOf(last.year);
  while (century <= end) {
    const start = centuryStart(century);
    out.push({ century, start, end: start + 99, total: totals.get(century) ?? 0 });
    century = century === -1 ? 1 : century + 1;
  }
  return out;
}

export interface AgeRun {
  age: number;
  from: number;
  to: number;
}

/** Stretches where the furthest age stayed the same. */
export function ageRuns(stats: readonly Stat[]): AgeRun[] {
  const out: AgeRun[] = [];
  for (const stat of stats) {
    const run = out[out.length - 1];
    if (run && run.age === stat.furthestAge) run.to = stat.year;
    else out.push({ age: stat.furthestAge, from: stat.year, to: stat.year });
  }
  for (let i = 0; i + 1 < out.length; i++) out[i]!.to = out[i + 1]!.from;
  return out;
}

/** The decades of the last `span` years, or all of them for null. */
export function windowOf(stats: readonly Stat[], span: number | null): Stat[] {
  const last = stats[stats.length - 1];
  if (!last || span === null) return stats.slice();
  const from = last.year - span;
  let low = 0;
  while (low < stats.length && stats[low]!.year < from) low++;
  return stats.slice(low);
}

/** Index of the decade nearest to a year. -1 for no data. */
export function nearest(stats: readonly Stat[], year: number): number {
  let low = 0;
  let high = stats.length - 1;
  if (high < 0) return -1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (stats[mid]!.year < year) low = mid + 1;
    else high = mid;
  }
  if (low > 0 && year - stats[low - 1]!.year <= stats[low]!.year - year) return low - 1;
  return low;
}

/** Moves labels apart by `gap`, keeping their order and staying within min to max. */
export function spread(ys: readonly number[], gap: number, min: number, max: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]! || a - b);
  const out = ys.slice();
  let prev = min - gap;
  for (const i of order) {
    out[i] = Math.max(ys[i]!, prev + gap);
    prev = out[i]!;
  }
  let next = max + gap;
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k]!;
    out[i] = Math.min(out[i]!, next - gap);
    next = out[i]!;
  }
  return out;
}

export interface KeyFigures {
  people: number | null;
  ever: number;
  longest: { civ: Civ; years: number } | null;
  biggest: Settlement | null;
  deadliest: CenturyWars | null;
}

export function keyFigures(stats: readonly Stat[], civs: Iterable<Civ>, standing: Iterable<Settlement>, year: number): KeyFigures {
  let ever = 0;
  let longest: KeyFigures["longest"] = null;
  for (const civ of civs) {
    if (civ.stage <= 0) continue;
    ever++;
    const years = (civ.endedYear ?? year) - civ.foundedYear;
    if (!longest || years > longest.years || (years === longest.years && civ.id < longest.civ.id)) longest = { civ, years };
  }
  let biggest: Settlement | null = null;
  for (const settlement of standing) {
    if (!biggest || settlement.population > biggest.population || (settlement.population === biggest.population && settlement.id < biggest.id)) biggest = settlement;
  }
  let deadliest: CenturyWars | null = null;
  for (const century of warsPerCentury(stats)) if (century.total > 0 && (!deadliest || century.total > deadliest.total)) deadliest = century;
  const last = stats[stats.length - 1];
  return { people: last ? last.population : null, ever, longest, biggest, deadliest };
}

/** The biggest civs at each of the last decades. Collected by the panel itself, because the core only keeps totals. */
export class Rivals {
  readonly years: number[] = [];
  readonly #entries: [number, number][][] = [];
  readonly #keep: number;

  constructor(keep = 70) {
    this.#keep = keep;
  }

  get length(): number {
    return this.years.length;
  }

  /** `civs` in any order. Keeps the 8 biggest. A year seen twice replaces the first time. */
  record(year: number, civs: readonly { id: number; population: number }[]): void {
    const top = civs
      .slice()
      .sort((a, b) => b.population - a.population || a.id - b.id)
      .slice(0, 8)
      .map((civ): [number, number] => [civ.id, civ.population]);
    const last = this.years.length - 1;
    if (last >= 0 && this.years[last]! >= year) {
      this.years[last] = year;
      this.#entries[last] = top;
      return;
    }
    this.years.push(year);
    this.#entries.push(top);
    if (this.years.length > this.#keep) {
      this.years.shift();
      this.#entries.shift();
    }
  }

  /** The five civs with the highest peak in the last `span` years, and their values per recorded decade (NaN where absent). */
  series(span: number): { years: number[]; ids: number[]; values: number[][] } {
    const end = this.years[this.years.length - 1];
    if (end === undefined) return { years: [], ids: [], values: [] };
    const from = this.years.findIndex((year) => year >= end - span);
    const years = this.years.slice(from);
    const rows = this.#entries.slice(from);
    const peak = new Map<number, number>();
    for (const row of rows) for (const [id, population] of row) peak.set(id, Math.max(peak.get(id) ?? 0, population));
    const ids = [...peak.keys()].sort((a, b) => peak.get(b)! - peak.get(a)! || a - b).slice(0, 5);
    const values = ids.map((id) => rows.map((row) => row.find((entry) => entry[0] === id)?.[1] ?? Number.NaN));
    return { years, ids, values };
  }
}

/** 0400: "Medieval, 2 ages ahead of the furthest behind", or just the age when every realm shares it. */
export function ageGapText(furthest: number, lagging: number, names: readonly string[] = AGES): string {
  const name = names[Math.round(furthest)] ?? String(furthest);
  const gap = Math.max(0, Math.round(furthest) - Math.round(lagging));
  if (gap === 0) return name;
  return `${name}, ${gap} ${gap === 1 ? "age" : "ages"} ahead of the furthest behind`;
}

/** One discovery and how long it took to reach a third realm. */
export interface Spread {
  skill: string;
  first: number;
  /** Years from the first realm to the third, or null while fewer than three know it. */
  years: number | null;
}

const FIRST_TO = /^\*[^*]+\* was the first to (.+)\.$/;
const LEARNED_TO = /^\*[^*]+\* learned to (.+)\.$/;

/** 0398: how fast each discovery spread, from the first realm to know it to the third. The core
 * logs only the first three, so the third is when an idea was clearly on its way around the world. */
export function spreadTimes(events: readonly { year: number; type: number; text: string }[]): Spread[] {
  const out = new Map<string, { first: number; count: number; third: number | null }>();
  for (const event of events) {
    if (event.type !== 3) continue;
    const first = FIRST_TO.exec(event.text);
    if (first) {
      if (!out.has(first[1]!)) out.set(first[1]!, { first: event.year, count: 1, third: null });
      continue;
    }
    const learned = LEARNED_TO.exec(event.text);
    const seen = learned ? out.get(learned[1]!) : undefined;
    if (!seen) continue;
    seen.count += 1;
    if (seen.count === 3) seen.third = event.year;
  }
  return [...out].map(([skill, s]) => ({ skill, first: s.first, years: s.third === null ? null : s.third - s.first })).sort((a, b) => a.first - b.first);
}
