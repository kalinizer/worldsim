import type { Civ, Faith, Folk, Lands } from "../contract";
import { CIV_COLORS } from "../map/palette";
import { type RegionPaint } from "./map-modes-paint";
import { EDGE_COLORS, PULL, PUSH, SLIDE } from "./plates-paint";

export const MODES = ["religion", "peoples", "wealth", "development", "plates"] as const;
export type ModeName = (typeof MODES)[number];
export const MODE_LABEL: Record<ModeName, string> = {
  religion: "Religion", peoples: "Peoples", wealth: "Wealth", development: "Development", plates: "Plates",
};

const pack = (hex: string) => parseInt(hex.slice(1), 16);
export const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;
const mix = (a: number, b: number, t: number) => {
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
};

const FOLK_ALPHA = 115;
export const WEALTH_STEPS = 5;
export const DEV_STEPS = 6;
const STONE = pack(CIV_COLORS[0][0]);
const BRASS = pack("#D4A85A");
export const WEALTH_COLORS = Array.from({ length: WEALTH_STEPS }, (_, s) => mix(STONE, BRASS, s / (WEALTH_STEPS - 1)));
const DEV_COLOR = pack(CIV_COLORS[5][0]);
const WEALTH_ALPHA = 150;
const DEV_ALPHA = [40, 75, 110, 145, 180, 215];
export const WEALTH_WORDS = ["Poor", "Modest", "Comfortable", "Rich", "Richest"];
export const DEV_WORDS = ["Wild", "Settled", "Farmed", "Built up", "Advanced", "Flourishing"];

/** Wealth in 5 steps, each half of the next one, from the richest civ now. */
export function wealthStep(wealth: number, richest: number): number {
  if (richest <= 0 || wealth <= 0) return 0;
  const ratio = wealth / richest;
  return ratio > 0.5 ? 4 : ratio > 0.25 ? 3 : ratio > 0.125 ? 2 : ratio > 0.0625 ? 1 : 0;
}

/** Development 0 to 255 in 6 even steps. */
export const devStep = (value: number): number => Math.min(DEV_STEPS - 1, Math.floor((value * DEV_STEPS) / 256));

/** Largest remainder, so the shares of a whole always add up to 100. */
export function shares(values: readonly number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v * 100) / total);
  const out = exact.map(Math.floor);
  const order = exact.map((e, i) => [e - out[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let left = 100 - out.reduce((a, b) => a + b, 0), k = 0; left > 0; left--, k++) out[order[k]![1]]!++;
  return out;
}

export interface Sources {
  lands: Lands;
  civs: ReadonlyMap<number, Civ>;
  faiths: ReadonlyMap<number, Faith>;
  folks: ReadonlyMap<number, Folk>;
  year: number;
}

const color = (index: number) => pack(CIV_COLORS[index % CIV_COLORS.length]![0]);

function richestNow({ lands, civs }: Sources): number {
  let richest = 0;
  for (let r = 1; r < lands.owner.length; r++) richest = Math.max(richest, civs.get(lands.owner[r]!)?.wealth ?? 0);
  return richest;
}

/** Fills `paint` for a mode from what the world looks like at one moment. */
export function fillPaint(mode: ModeName, s: Sources, paint: RegionPaint): void {
  const { lands } = s;
  paint.borders = mode === "religion" || mode === "peoples";
  const richest = mode === "wealth" ? richestNow(s) : 0;
  const holy = new Set<number>();
  if (mode === "religion") {
    for (const f of s.faiths.values()) {
      if (f.holyRegion && f.foundedYear <= s.year && (f.endedYear === null || f.endedYear > s.year)) holy.add(f.holyRegion);
    }
  }
  for (let r = 1; r < paint.group.length; r++) {
    const owner = lands.owner[r] ?? 0;
    let [group, base, hatch, alpha] = [0, 0, 0, 0];
    if (mode === "religion" || mode === "peoples") {
      const id = (mode === "religion" ? lands.faith[r] : lands.folk[r]) ?? 0;
      const own = mode === "religion" ? s.faiths.get(id) : s.folks.get(id);
      if (id && own) {
        const parent = own.parent ? (mode === "religion" ? s.faiths.get(own.parent) : s.folks.get(own.parent)) : undefined;
        group = id;
        base = color(own.color);
        hatch = parent ? color(parent.color) : 0;
        alpha = FOLK_ALPHA;
      }
    } else if (mode === "wealth") {
      const civ = civs(s, owner);
      if (civ) [group, alpha] = [wealthStep(civ.wealth, richest) + 1, WEALTH_ALPHA], (base = WEALTH_COLORS[group - 1]!);
    } else if (owner || lands.development[r]) {
      group = devStep(lands.development[r] ?? 0) + 1;
      [base, alpha] = [DEV_COLOR, DEV_ALPHA[group - 1]!];
    }
    paint.group[r] = group;
    paint.color[r] = base;
    paint.hatch[r] = hatch;
    paint.alpha[r] = alpha;
    paint.mark[r] = holy.has(r) ? 1 : 0;
    paint.owner[r] = owner;
  }
}

const civs = (s: Sources, id: number) => (id ? s.civs.get(id) : undefined);

export interface LegendRow {
  /** The group to highlight. */
  group: number;
  label: string;
  color: string;
  /** Percent, or null on a scale. */
  share: number | null;
  detail?: string;
}

export interface Legend {
  mode: ModeName;
  title: string;
  rows: LegendRow[];
  /** Entries left out of the list, with their share of all. */
  more: { count: number; share: number } | null;
  /** Shown instead of the rows when there is nothing to show. */
  note: string | null;
}

const BIGGEST = 8;

export function legendFor(mode: ModeName, s: Sources): Legend {
  const title = MODE_LABEL[mode];
  if (mode === "plates") {
    const row = (label: string, color: string, detail: string): LegendRow => ({ group: 0, label, color, share: null, detail });
    const rows = [
      row("Push together", EDGE_COLORS[PUSH], "mountains"),
      row("Pull apart", EDGE_COLORS[PULL], "rifts"),
      row("Slide past", EDGE_COLORS[SLIDE], "quakes"),
    ];
    return { mode, title: "Drifting plates", rows, more: null, note: null };
  }
  if (mode === "religion" || mode === "peoples") {
    const array = mode === "religion" ? s.lands.faith : s.lands.folk;
    const names = mode === "religion" ? s.faiths : s.folks;
    const people = new Map<number, number>();
    for (let r = 1; r < array.length; r++) {
      const id = array[r]!;
      if (id && names.has(id)) people.set(id, (people.get(id) ?? 0) + (s.lands.population[r] ?? 0));
    }
    const sorted = [...people].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    if (sorted.length === 0) {
      const note = mode === "religion" ? "No faith has taken hold yet. Peoples still follow no god." : "No peoples are counted yet.";
      return { mode, title, rows: [], more: null, note };
    }
    const top = sorted.slice(0, BIGGEST);
    const rest = sorted.slice(BIGGEST).reduce((a, [, n]) => a + n, 0);
    const pct = shares([...top.map(([, n]) => n), ...(rest > 0 ? [rest] : [])]);
    const rows = top.map(([id], i): LegendRow => {
      const item = names.get(id)!;
      return { group: id, label: item.name, color: hex(color(item.color)), share: pct[i]! };
    });
    const more = sorted.length > BIGGEST ? { count: sorted.length - BIGGEST, share: pct[top.length]! } : null;
    return { mode, title, rows, more, note: null };
  }
  if (mode === "wealth") {
    const rich = richestNow(s);
    if (rich <= 0) return { mode, title, rows: [], more: null, note: "No civilization has any wealth yet." };
    const rows = WEALTH_WORDS.map((label, i): LegendRow => ({
      group: i + 1, label, color: hex(WEALTH_COLORS[i]!), share: null,
      detail: ["under 6% of the richest", "6% to 12%", "12% to 25%", "25% to 50%", "over 50%"][i],
    }));
    return { mode, title: "Wealth, from the richest civ", rows, more: null, note: null };
  }
  const rows = DEV_WORDS.map((label, i): LegendRow => {
    const [lo, hi] = [Math.ceil((i * 256) / DEV_STEPS), Math.ceil(((i + 1) * 256) / DEV_STEPS) - 1];
    const shade = mix(0x11100e, DEV_COLOR, DEV_ALPHA[i]! / 255);
    return { group: i + 1, label, color: hex(shade), share: null, detail: `${lo} to ${hi}` };
  });
  return { mode, title: "Development of the land", rows, more: null, note: null };
}
