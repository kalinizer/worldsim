import { type Army, type Bloc, type Civ, type Faith, type Folk, LAND, type Lands } from "../contract";
import { CIV_COLORS, RIVER, WAR } from "../map/palette";
import { DEV_WORDS } from "../ui/text";
import { type RegionPaint } from "./map-modes-paint";
import { EDGE_COLORS, PULL, PUSH, SLIDE } from "./plates-paint";

export const MODES = ["religion", "peoples", "wealth", "development", "population", "government", "age", "fertility", "languages", "alliances", "military", "weather", "migration", "plates"] as const;
export type ModeName = (typeof MODES)[number];
export const MODE_LABEL: Record<ModeName, string> = {
  religion: "Religion", peoples: "Peoples", wealth: "Wealth", development: "Development", population: "Population",
  government: "Government", age: "Age", fertility: "Fertility", languages: "Languages", alliances: "Alliances", military: "Military", weather: "Weather", migration: "Migration", plates: "Plates",
};
/** 0552: one civ color per government code, in `GOVERNMENTS` order. */
export const GOVERNMENT_COLORS = [3, 1, 6, 11, 5, 2, 9].map((i) => parseInt(CIV_COLORS[i]![0].slice(1), 16));
export const GOVERNMENT_NAMES = ["Chiefdom", "Monarchy", "Republic", "Empire", "Democracy", "Dictatorship", "Theocracy"];
/** 0376: the age a realm has reached, from stone to sky. */
export const AGE_NAMES = ["Tribal", "Ancient", "Medieval", "Sail", "Industrial", "Modern", "Information", "Space"];
/** 0181: people per region, in steps against the most crowded region now. */
export const POPULATION_STEPS = 6;
export const POPULATION_WORDS = ["Empty", "Sparse", "Thin", "Settled", "Crowded", "Packed"];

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
const SKY = pack(CIV_COLORS[7][0]);
export const AGE_COLORS = AGE_NAMES.map((_, i) => mix(STONE, SKY, i / (AGE_NAMES.length - 1)));
const CROWD_COLOR = pack(CIV_COLORS[1][0]);
/** 0146: how well the land can feed people, from olive to jade. */
export const FERTILITY_WORDS = ["Barren", "Poor", "Fair", "Good", "Rich"];
export const FERTILITY_COLORS = FERTILITY_WORDS.map((_, i) => mix(pack(CIV_COLORS[3][0]), pack(CIV_COLORS[5][0]), i / (FERTILITY_WORDS.length - 1)));

/**
 * Fertility in 5 steps, 1 to 5, by rank among the land regions, so each step holds about a fifth of the land.
 * 0 is the sea. Ties share a step, so a step can hold a little more.
 */
export function fertilitySteps(regions: readonly { id: number; fertility: number }[], regionCount: number): Uint8Array {
  const steps = new Uint8Array(regionCount + 1);
  const land = regions.filter((r) => r.fertility > 0).sort((a, b) => a.fertility - b.fertility || a.id - b.id);
  let below = 0;
  for (let i = 0; i < land.length; i++) {
    if (i > 0 && land[i]!.fertility > land[i - 1]!.fertility) below = i;
    steps[land[i]!.id] = 1 + Math.min(FERTILITY_WORDS.length - 1, Math.floor((below * FERTILITY_WORDS.length) / land.length));
  }
  return steps;
}

/** People in a region in 6 steps, each half of the next, from the most crowded region. */
export function populationStep(people: number, most: number): number {
  if (most <= 0 || people <= 0) return 0;
  const ratio = people / most;
  return ratio > 0.5 ? 5 : ratio > 0.25 ? 4 : ratio > 0.1 ? 3 : ratio > 0.03 ? 2 : ratio > 0.005 ? 1 : 0;
}
const WEALTH_ALPHA = 150;
const DEV_ALPHA = [40, 75, 110, 145, 180, 215];
export const WEALTH_WORDS = ["Poor", "Modest", "Comfortable", "Rich", "Richest"];
export { DEV_WORDS };

/** 0455: the oldest ancestor of a people: the root of its language family. Safe against loops. */
export function familyOf(folks: ReadonlyMap<number, Folk>, id: number): number {
  let at = id;
  const seen = new Set<number>();
  for (;;) {
    const parent = folks.get(at)?.parent ?? 0;
    if (!parent || !folks.has(parent) || seen.has(parent)) return at;
    seen.add(at);
    at = parent;
  }
}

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
  /** One fertility step per region, from `fertilitySteps`. Only the fertility mode reads it. */
  fertility?: Uint8Array;
  /** Alliances, unions and coalitions. Only the alliances mode reads them. */
  blocs?: ReadonlyMap<number, Bloc>;
  /** 0694: realms locked in a rivalry with another realm now. Only the alliances mode reads them. */
  rivals?: ReadonlySet<number>;
  /** Armies in the field now. Only the military mode reads them; empty for the past. */
  armies?: readonly Army[];
  /** 0739: regions people left (1) or moved to (2) in recent migrations. Only the migration mode reads them. */
  flows?: ReadonlyMap<number, number>;
}

/** The paint group for rival realms outside any bloc; bloc ids never reach it. */
export const RIVAL_GROUP = 65_535;

/** 0694: realms in a rivalry at or above this tension show as rivals. */
export const RIVAL_LEVEL = 0.4;

/** 0694: every realm in a rival pair whose tension is at least `RIVAL_LEVEL`. */
export function rivalsOf(tensions: readonly { civ: number; other: number; level: number }[]): Set<number> {
  const out = new Set<number>();
  for (const t of tensions) {
    if (t.other !== 0 && t.level >= RIVAL_LEVEL) {
      out.add(t.civ);
      out.add(t.other);
    }
  }
  return out;
}

/** 0101: the weather that marks the land now, worst first. Ash and smog are skies too. */
export const WEATHER: readonly { bit: number; label: string; color: number }[] = [
  { bit: LAND.ash, label: "Ash fall", color: pack("#635C53") },
  { bit: LAND.flooded, label: "Flood", color: pack(RIVER) },
  { bit: LAND.frozen, label: "Hard freeze", color: pack(CIV_COLORS[7][0]) },
  { bit: LAND.drought, label: "Drought", color: pack("#D4A02F") },
  { bit: LAND.smog, label: "Smog", color: pack("#8E8476") },
];

/** 0101: the weather step of a region, 1 to 5 in `WEATHER` order, or 0 for fair weather. */
export function weatherStep(state: number): number {
  const at = WEATHER.findIndex((w) => (state & w.bit) !== 0);
  return at + 1;
}

/** 0666: how hard each realm is fighting, from its armies in the field. */
/** 0739: how many years of migrations the migration mode shows. */
export const FLOW_YEARS = 60;
export const FLOW_WORDS = ["People left", "People arrived"];
export const FLOW_COLORS = [pack(CIV_COLORS[2][0]), pack(CIV_COLORS[5][0])];

/** 0739: regions people left and regions they moved to, from migrations as `{ from, to }`, newest first.
 * A region both left and reached keeps the newest. */
export function flowSteps(moves: readonly { from: number; to: number }[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const { from, to } of moves) {
    if (!out.has(from)) out.set(from, 1);
    if (!out.has(to)) out.set(to, 2);
  }
  return out;
}

export const MIGHT_WORDS = ["Skirmishing", "Light", "Steady", "Heavy", "Overwhelming"];
export const MIGHT_COLORS = MIGHT_WORDS.map((_, i) => mix(pack(CIV_COLORS[0][0]), pack(WAR), (i + 1) / MIGHT_WORDS.length));

/** 0666: each realm's armies in the field added up, in steps 1 to 5 against the realm that fields the most. */
export function mightSteps(armies: readonly Army[]): Map<number, number> {
  const sum = new Map<number, number>();
  for (const army of armies) sum.set(army.civ, (sum.get(army.civ) ?? 0) + army.strength);
  const most = Math.max(0, ...sum.values());
  const out = new Map<number, number>();
  if (most <= 0) return out;
  for (const [civ, total] of sum) out.set(civ, Math.min(MIGHT_WORDS.length, Math.max(1, Math.ceil((total / most) * MIGHT_WORDS.length))));
  return out;
}

/** Bloc kinds in the order a realm's bloc is chosen: a union binds tighter than an alliance. */
const BLOC_ORDER = [2, 1, 0];

/**
 * 0694: the bloc each realm stood in at `year`: a union first, then an alliance, then a coalition.
 * A puppet stands with its overlord. Realms in none are left out.
 */
export function blocOfRealm(s: Pick<Sources, "civs" | "year" | "blocs">): Map<number, number> {
  const out = new Map<number, number>();
  const open = [...(s.blocs?.values() ?? [])].filter((b) => b.foundedYear <= s.year && (b.endedYear === null || b.endedYear > s.year) && BLOC_ORDER.includes(b.kind));
  open.sort((a, b) => BLOC_ORDER.indexOf(a.kind) - BLOC_ORDER.indexOf(b.kind) || a.id - b.id);
  for (const bloc of open) for (const member of bloc.members) if (!out.has(member)) out.set(member, bloc.id);
  for (const civ of s.civs.values()) {
    const lord = civ.overlord ? out.get(civ.overlord) : undefined;
    if (lord !== undefined && !out.has(civ.id)) out.set(civ.id, lord);
  }
  return out;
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
  paint.borders = mode === "religion" || mode === "peoples" || mode === "languages" || mode === "alliances";
  const families = new Map<number, number>();
  const sides = mode === "alliances" ? blocOfRealm(s) : null;
  const might = mode === "military" ? mightSteps(s.armies ?? []) : null;
  const richest = mode === "wealth" ? richestNow(s) : 0;
  let most = 0;
  if (mode === "population") for (let r = 1; r < lands.population.length; r++) most = Math.max(most, lands.population[r] ?? 0);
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
    } else if (mode === "languages") {
      const folk = lands.folk[r] ?? 0;
      if (folk && s.folks.has(folk)) {
        let root = families.get(folk);
        if (root === undefined) families.set(folk, (root = familyOf(s.folks, folk)));
        [group, base, alpha] = [root, color(s.folks.get(root)!.color), FOLK_ALPHA];
      }
    } else if (sides) {
      const bloc = sides.get(owner);
      const rival = owner !== 0 && (s.rivals?.has(owner) ?? false);
      if (bloc !== undefined) {
        const lord = civs(s, owner)?.overlord ?? 0;
        [group, base, alpha] = [bloc, color(bloc), FOLK_ALPHA];
        if (lord) hatch = color(civs(s, lord)?.color ?? 0);
        else if (rival) hatch = pack(WAR);
      } else if (rival) {
        [group, base, alpha] = [RIVAL_GROUP, pack(WAR), FOLK_ALPHA];
      }
    } else if (mode === "weather") {
      const step = weatherStep(lands.state[r] ?? 0);
      if (step > 0) [group, base, alpha] = [step, WEATHER[step - 1]!.color, WEALTH_ALPHA];
    } else if (mode === "migration") {
      const step = s.flows?.get(r) ?? 0;
      if (step > 0) [group, base, alpha] = [step, FLOW_COLORS[step - 1]!, WEALTH_ALPHA];
    } else if (might) {
      const step = might.get(owner) ?? 0;
      if (step > 0) [group, base, alpha] = [step, MIGHT_COLORS[step - 1]!, WEALTH_ALPHA];
    } else if (mode === "wealth") {
      const civ = civs(s, owner);
      if (civ) [group, alpha] = [wealthStep(civ.wealth, richest) + 1, WEALTH_ALPHA], (base = WEALTH_COLORS[group - 1]!);
    } else if (mode === "government") {
      const civ = civs(s, owner);
      if (civ && civ.stage > 0) [group, base, alpha] = [civ.government + 1, GOVERNMENT_COLORS[civ.government] ?? STONE, WEALTH_ALPHA];
    } else if (mode === "age") {
      const civ = civs(s, owner);
      if (civ) [group, base, alpha] = [civ.age + 1, AGE_COLORS[civ.age] ?? STONE, WEALTH_ALPHA];
    } else if (mode === "fertility") {
      const step = s.fertility?.[r] ?? 0;
      if (step > 0) [group, base, alpha] = [step, FERTILITY_COLORS[step - 1]!, WEALTH_ALPHA];
    } else if (mode === "population") {
      const step = populationStep(lands.population[r] ?? 0, most);
      if (step > 0) [group, base, alpha] = [step + 1, CROWD_COLOR, DEV_ALPHA[step]!];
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
  if (mode === "languages") {
    const people = new Map<number, number>();
    for (let r = 1; r < s.lands.folk.length; r++) {
      const id = s.lands.folk[r]!;
      if (!id || !s.folks.has(id)) continue;
      const root = familyOf(s.folks, id);
      people.set(root, (people.get(root) ?? 0) + (s.lands.population[r] ?? 0));
    }
    const sorted = [...people].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    if (sorted.length === 0) return { mode, title, rows: [], more: null, note: "No language is spoken by enough people to count yet." };
    const top = sorted.slice(0, BIGGEST);
    const rest = sorted.slice(BIGGEST).reduce((a, [, n]) => a + n, 0);
    const pct = shares([...top.map(([, n]) => n), ...(rest > 0 ? [rest] : [])]);
    const rows = top.map(([id], i): LegendRow => {
      const root = s.folks.get(id)!;
      return { group: id, label: `${root.language || root.name} tongues`, color: hex(color(root.color)), share: pct[i]! };
    });
    const more = sorted.length > BIGGEST ? { count: sorted.length - BIGGEST, share: pct[top.length]! } : null;
    return { mode, title: "Language families, share of the people", rows, more, note: null };
  }
  if (mode === "alliances") {
    const sides = blocOfRealm(s);
    const land = new Map<number, number>();
    for (let r = 1; r < s.lands.owner.length; r++) {
      const bloc = sides.get(s.lands.owner[r] ?? 0);
      if (bloc !== undefined) land.set(bloc, (land.get(bloc) ?? 0) + 1);
    }
    const sorted = [...land].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const rivalRow: LegendRow[] = s.rivals?.size ? [{ group: RIVAL_GROUP, label: "Rivals", color: hex(pack(WAR)), share: null, detail: "red stripes in a bloc" }] : [];
    if (sorted.length === 0) {
      return { mode, title, rows: rivalRow, more: null, note: "No realms stand together in an alliance yet." };
    }
    const top = sorted.slice(0, BIGGEST);
    const rest = sorted.slice(BIGGEST).reduce((a, [, n]) => a + n, 0);
    const pct = shares([...top.map(([, n]) => n), ...(rest > 0 ? [rest] : [])]);
    const rows = top.map(([id], i): LegendRow => ({ group: id, label: s.blocs?.get(id)?.name ?? "A bloc", color: hex(color(id)), share: pct[i]! }));
    const more = sorted.length > BIGGEST ? { count: sorted.length - BIGGEST, share: pct[top.length]! } : null;
    return { mode, title: "Alliances, share of the land held", rows: [...rows, ...rivalRow], more, note: "Striped land belongs to a puppet of the bloc." };
  }
  if (mode === "weather") {
    const counts = WEATHER.map(() => 0);
    for (let r = 1; r < s.lands.state.length; r++) {
      const step = weatherStep(s.lands.state[r] ?? 0);
      if (step > 0) counts[step - 1]!++;
    }
    const rows = WEATHER.map((w, i): LegendRow => ({ group: i + 1, label: w.label, color: hex(w.color), share: null, detail: counts[i] ? `${counts[i]} ${counts[i] === 1 ? "region" : "regions"}` : "none now" }));
    const any = counts.some((n) => n > 0);
    return { mode, title: "Weather on the land now", rows, more: null, note: any ? null : "Fair weather everywhere this year." };
  }
  if (mode === "migration") {
    const flows = s.flows ?? new Map<number, number>();
    if (flows.size === 0) return { mode, title, rows: [], more: null, note: `No great migrations in the last ${FLOW_YEARS} years.` };
    const counts = [0, 0];
    for (const step of flows.values()) counts[step - 1]!++;
    const rows = FLOW_WORDS.map((label, i): LegendRow => ({ group: i + 1, label, color: hex(FLOW_COLORS[i]!), share: null, detail: `${counts[i]} ${counts[i] === 1 ? "region" : "regions"}` }));
    return { mode, title: `Migrations of the last ${FLOW_YEARS} years`, rows, more: null, note: null };
  }
  if (mode === "military") {
    const might = mightSteps(s.armies ?? []);
    if (might.size === 0) return { mode, title, rows: [], more: null, note: "No armies are in the field." };
    const rows = MIGHT_WORDS.map((label, i): LegendRow => ({ group: i + 1, label, color: hex(MIGHT_COLORS[i]!), share: null }));
    return { mode, title: "Armies in the field, against the realm that fields the most", rows, more: null, note: `${might.size} ${might.size === 1 ? "realm is" : "realms are"} fighting now.` };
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
  if (mode === "government") {
    const counts = new Map<number, number>();
    for (let r = 1; r < s.lands.owner.length; r++) {
      const civ = civs(s, s.lands.owner[r] ?? 0);
      if (civ && civ.stage > 0) counts.set(civ.government, (counts.get(civ.government) ?? 0) + 1);
    }
    if (counts.size === 0) return { mode, title, rows: [], more: null, note: "No realm has a government yet." };
    const kinds = [...counts.keys()].sort((a, b) => a - b);
    const pct = shares(kinds.map((k) => counts.get(k)!));
    const rows = kinds.map((k, i): LegendRow => ({ group: k + 1, label: GOVERNMENT_NAMES[k] ?? "Other", color: hex(GOVERNMENT_COLORS[k] ?? STONE), share: pct[i]! }));
    return { mode, title: "Government, share of the land", rows, more: null, note: null };
  }
  if (mode === "age") {
    const rows = AGE_NAMES.map((label, i): LegendRow => ({ group: i + 1, label, color: hex(AGE_COLORS[i]!), share: null }));
    return { mode, title: "Age each realm has reached", rows, more: null, note: null };
  }
  if (mode === "fertility") {
    const rows = FERTILITY_WORDS.map((label, i): LegendRow => ({ group: i + 1, label, color: hex(FERTILITY_COLORS[i]!), share: null }));
    return { mode, title: "How well the land feeds people", rows, more: null, note: "Each step holds about a fifth of the land." };
  }
  if (mode === "population") {
    const rows = POPULATION_WORDS.slice(1).map((label, i): LegendRow => ({
      group: i + 2, label, color: hex(mix(0x11100e, CROWD_COLOR, DEV_ALPHA[i + 1]! / 255)), share: null,
      detail: ["under 3% of the most crowded", "3% to 10%", "10% to 25%", "25% to 50%", "over 50%"][i],
    }));
    return { mode, title: "People, from the most crowded region", rows, more: null, note: null };
  }
  const rows = DEV_WORDS.map((label, i): LegendRow => {
    const [lo, hi] = [Math.ceil((i * 256) / DEV_STEPS), Math.ceil(((i + 1) * 256) / DEV_STEPS) - 1];
    const shade = mix(0x11100e, DEV_COLOR, DEV_ALPHA[i]! / 255);
    return { group: i + 1, label, color: hex(shade), share: null, detail: `${lo} to ${hi}` };
  });
  return { mode, title: "Development of the land", rows, more: null, note: null };
}
