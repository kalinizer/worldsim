import type { ActView, Civ, GodFrame, GodView, HistoryEvent, Lands, Report } from "../contract";
import { CIV_COLORS } from "../map/palette";
import { AGES, formatPeople } from "../ui/text";
import { formatYear } from "../year";
import type { RegionPaint } from "./map-modes-paint";

export const ASCEND = 0;
export const ANSWER = 23;
export const FOLLOW = 24;
export const ACCEPT = 27;
export const LIVE = 32;

export const MODE = { alone: 1, hard: 2, trial: 4 } as const;

/** Groups in the order they are shown, with a word about each. */
export const GROUPS: readonly { name: string; note: string }[] = [
  { name: "Whisper", note: "They decide for themselves." },
  { name: "Give", note: "Kind, and too much of it makes them weak." },
  { name: "Law", note: "Lasts for centuries, and changes on the way." },
  { name: "Shape", note: "Leaves something behind in the land." },
  { name: "See", note: "Know more, and prepare." },
  { name: "Small", note: "Costs little or nothing." },
  { name: "Gods", note: "You are not alone up here." },
  { name: "Wrath", note: "They will remember it." },
];

export interface Beginning {
  domain: number;
  gift: number;
  flaw: number;
  alone: boolean;
  hard: boolean;
  trial: boolean;
}

/** Packs the choices at the start into the one number the core wants. */
export function beginningCode(b: Beginning): number {
  const mode = (b.alone ? MODE.alone : 0) + (b.hard ? MODE.hard : 0) + (b.trial ? MODE.trial : 0);
  return b.domain + 10 * b.gift + 100 * b.flaw + 1000 * mode;
}

/** Peoples that can be chosen, largest first. */
export function choosable(civs: ReadonlyMap<number, Civ>): Civ[] {
  return [...civs.values()].filter((civ) => civ.endedYear === null && civ.population > 0).sort((a, b) => b.population - a.population || a.id - b.id);
}

/** Looks random, but the same world in the same year always gives the same answer. */
export function fate(seed: number, year: number, turn: number, count: number): number {
  let x = (seed ^ Math.imul(year + 3000, 0x9e3779b1) ^ Math.imul(turn + 1, 0x85ebca6b)) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39) >>> 0;
  return count > 0 ? ((x ^ (x >>> 15)) >>> 0) % count : 0;
}

export function groupsOf(acts: readonly ActView[]): { name: string; note: string; acts: ActView[] }[] {
  return GROUPS.map((group) => ({ ...group, acts: acts.filter((act) => act.group === group.name) })).filter((group) => group.acts.length > 0);
}

/** Why an act cannot be done now, or empty. */
export function blockedBy(act: ActView, view: GodView): string {
  if (act.blocked) return act.blocked;
  return act.cost > view.favor ? `Needs ${act.cost} favor` : "";
}

/** Rows "before and after" for the report. Those that stayed the same are left out, except people. */
export function changeRows(report: Report): { label: string; before: string; after: string; way: -1 | 0 | 1 }[] {
  const { before, after } = report;
  const rank = (value: number) => (value ? `#${value}` : "a tribe");
  const rows: [string, string, string, number][] = [
    ["People", formatPeople(before.people), formatPeople(after.people), after.people - before.people],
    ["Settlements", String(before.towns), String(after.towns), after.towns - before.towns],
    ["Regions", String(before.land), String(after.land), after.land - before.land],
    ["Age", AGES[before.age] ?? "", AGES[after.age] ?? "", after.age - before.age],
    ["Among realms", rank(before.rank), rank(after.rank), (before.rank || 99) - (after.rank || 99)],
    ["Believers", formatPeople(before.believers), formatPeople(after.believers), after.believers - before.believers],
    ["Your laws kept", String(before.laws), String(after.laws), after.laws - before.laws],
  ];
  return rows
    .filter(([label, a, b]) => label === "People" || a !== b)
    .map(([label, a, b, way]) => ({ label, before: a, after: b, way: Math.sign(way) as -1 | 0 | 1 }));
}

export function reportTitle(report: Report): string {
  const { before, after } = report;
  if (!after.civ) return `What became of ${before.name}`;
  if (after.civ !== before.civ) return `${before.name} is gone. ${after.name} remembers you`;
  if (after.people > before.people * 2) return `${after.name} has flourished`;
  if (after.people < before.people * 0.6) return `Hard times for ${after.name}`;
  return `What became of ${after.name}`;
}

/** How the report looks, by how far the people have come. */
export function paperOf(age: number): "clay" | "scroll" | "print" | "screen" {
  return age <= 0 ? "clay" : age <= 3 ? "scroll" : age <= 5 ? "print" : "screen";
}

export function compareText(here: { people: number; towns: number; name: string }, there: { people: number; towns: number; name: string } | null): string {
  if (!there || there.people === 0) return "Without it, they would be gone by now.";
  const ratio = here.people / Math.max(1, there.people);
  const other = `${there.name} with ${formatPeople(there.people)} people and ${there.towns} ${there.towns === 1 ? "settlement" : "settlements"}`;
  if (ratio > 1.15) return `Without it: ${other}. It helped, in the end.`;
  if (ratio < 0.87) return `Without it: ${other}. They would be better off.`;
  return `Without it: ${other}. It made no big difference.`;
}

/** The player is brass, the other gods take colors from the palette. */
export function godColor(god: number): string {
  return god <= 1 ? "#D4A85A" : CIV_COLORS[1 + (((god - 2) * 5 + 3) % (CIV_COLORS.length - 1))]![0];
}

export function fillBelief(paint: RegionPaint, god: GodFrame | null, lands: Lands): void {
  for (let region = 1; region < paint.group.length; region++) {
    const leading = god?.leading[region] ?? 0;
    paint.group[region] = leading;
    paint.color[region] = leading ? Number.parseInt(godColor(leading).slice(1), 16) : 0;
    paint.alpha[region] = leading ? 50 + Math.round((god!.strength[region]! / 255) * 170) : 0;
    paint.owner[region] = lands.owner[region]!;
  }
}

export function years(from: number, to: number): string {
  return `${formatYear(from)} to ${formatYear(to)}`;
}

/** The most telling things that happened to the own people, in time order, without those already told as echoes. */
export function milestones(events: readonly HistoryEvent[], report: Report, most = 6): HistoryEvent[] {
  const told = new Set(report.deeds.flatMap((deed) => deed.echoes.map((echo) => echo.event)));
  const flocks = new Set(report.flocks);
  const weight = (event: HistoryEvent) => (event.epoch ? 4 : 0) + (event.civs[0] !== undefined && flocks.has(event.civs[0]) ? 2 : 0) + ([0, 1, 4, 6].includes(event.type) ? 1 : 0);
  const fitting = events.filter((event) => event.year > report.before.year && event.major && !told.has(event.id) && event.civs.some((civ) => flocks.has(civ)));
  const best = fitting.sort((a, b) => weight(b) - weight(a) || a.id - b.id).slice(0, most);
  return best.sort((a, b) => a.id - b.id);
}
