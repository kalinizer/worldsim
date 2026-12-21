import type { BuildProject, CityDetail, Civ, HistoryEvent, Settlement, Site } from "../contract";
import { formatYear } from "../year";

/** "once *Oldname*, then *Othername*" or null when the town never had another name. */
export function formerNamesText(names: readonly string[]): string | null {
  if (names.length === 0) return null;
  return names.map((name, index) => `${index === 0 ? "once" : "then"} *${name}*`).join(", ");
}

export interface Holding {
  civ: number;
  from: number;
  /** null while still held. */
  to: number | null;
}

/** Everyone who held the town, oldest first, with the years they held it. */
export function holdings(detail: Pick<CityDetail, "owners">, settlement: Pick<Settlement, "foundedYear" | "endedYear">): Holding[] {
  const owners = detail.owners;
  return owners.map((owner, index) => ({
    civ: owner.civ,
    from: index === 0 ? Math.min(owner.sinceYear, settlement.foundedYear) : owner.sinceYear,
    to: owners[index + 1]?.sinceYear ?? settlement.endedYear,
  }));
}

export function yearsText(holding: Holding): string {
  return holding.to === null ? `${formatYear(holding.from)} to now` : `${formatYear(holding.from)} to ${formatYear(holding.to)}`;
}

export function foundedText(settlement: Pick<Settlement, "foundedYear" | "endedYear">): string {
  const founded = `Founded in ${formatYear(settlement.foundedYear)}`;
  return settlement.endedYear === null ? founded : `${founded}. Abandoned in ${formatYear(settlement.endedYear)}`;
}

export function abandonedText(settlement: Pick<Settlement, "endedYear">): string | null {
  return settlement.endedYear === null ? null : `Abandoned in ${formatYear(settlement.endedYear)}`;
}

/** The age to draw: the owner's, or the last owner's for a town that ended. */
export function drawnAge(civ: Pick<Civ, "age"> | undefined): number {
  return Math.max(0, Math.min(7, civ?.age ?? 0));
}

/** The picture is redrawn when this changes. */
export function lookKey(settlement: Settlement, age: number, owners: number): string {
  const step = Math.floor(Math.log2(settlement.population + 1) * 3);
  return `${settlement.size}|${age}|${settlement.civ}|${step}|${settlement.endedYear !== null}|${owners}`;
}

/** Site kinds that people build, by `site_kind`, in a word. Ruins, craters, digs and space sites are left out. */
const BUILT_WORDS: Readonly<Record<number, string>> = { 1: "wonder", 2: "temple", 3: "wall", 4: "canal", 5: "dam", 9: "monument", 10: "launch site" };

export interface BuiltThing {
  name: string;
  word: string;
  /** The year it was finished, or when it is due. */
  year: number;
  done: boolean;
  /** 0218: how far along a work still being built is, 0 to 1. Missing once done. */
  progress?: number;
}

/** What went up at a town's region in the last hundred years, newest first, then what is being built there. */
export function builtThisCentury(
  sites: Iterable<Pick<Site, "kind" | "name" | "region" | "builtYear" | "endedYear">>,
  projects: readonly (Pick<BuildProject, "kind" | "name" | "region" | "finishYear"> & Partial<Pick<BuildProject, "startYear">>)[],
  region: number,
  year: number,
): BuiltThing[] {
  const done: BuiltThing[] = [];
  for (const site of sites) {
    const word = BUILT_WORDS[site.kind];
    if (!word || site.region !== region || site.endedYear !== null) continue;
    if (site.builtYear > year || year - site.builtYear >= 100) continue;
    done.push({ name: site.name, word, year: site.builtYear, done: true });
  }
  done.sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
  const going = projects
    .filter((project) => project.region === region && BUILT_WORDS[project.kind] !== undefined)
    .map((project) => ({ name: project.name, word: BUILT_WORDS[project.kind]!, year: project.finishYear, done: false, progress: workDone(project.startYear ?? year, project.finishYear, year) }));
  return [...going, ...done];
}

/** "finished 1240" or "due by 1260". */
export function builtYearText(thing: BuiltThing): string {
  return thing.done ? `finished ${formatYear(thing.year)}` : `due by ${formatYear(thing.year)}`;
}

/** The event type of droughts, plagues, floods and the like. */
const DISASTER = 6;

/** Disasters that struck a region, newest first, at most `most`. */
export function disastersAt(events: readonly HistoryEvent[], region: number, most = 8): HistoryEvent[] {
  const found: HistoryEvent[] = [];
  for (let i = events.length - 1; i >= 0 && found.length < most; i--) {
    const event = events[i]!;
    if (event.type === DISASTER && event.region === region) found.push(event);
  }
  return found;
}

/** 0928: the town's owners as a strip of shares over its whole life, oldest first. */
export function ownerStrip(holdings: readonly Holding[], now: number): { civ: number; share: number }[] {
  const spans = holdings.map((h) => ({ civ: h.civ, years: Math.max(0, (h.to ?? now) - h.from) }));
  const total = spans.reduce((sum, s) => sum + s.years, 0);
  if (total <= 0) return [];
  return spans.filter((s) => s.years > 0).map((s) => ({ civ: s.civ, share: s.years / total }));
}

const LEGENDS = [
  "They say {folk} hunters followed a white stag to the spring where {town} now stands.",
  "The tale goes that the first families of {town} were led here by a dream of their eldest.",
  "Old songs hold that {town} was built where a lost herd was found again, fat and safe.",
  "It is told that {founder} chose the place for {town} by where an arrow fell.",
  "The founders of {town}, they say, swore never to leave while its first well gave water.",
  "Storytellers claim {town} began as a ferry hut, and grew around the ferryman's fire.",
  "A legend of the {folk} says the hill of {town} was a sleeping giant, and the first houses kept him asleep.",
  "They say the first stone of {town} was laid on a night with two moons in the water.",
] as const;

/** 0233: who founded the town and the story its people tell about it. Made up for color, stable per town. */
export function foundingLegend(town: Pick<Settlement, "id" | "name">, founder: string | null, folk: string | null): string {
  let h = Math.imul(town.id ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  const pick = LEGENDS[(h >>> 0) % LEGENDS.length]!;
  return pick
    .replaceAll("{town}", town.name)
    .replaceAll("{founder}", founder ? `*${founder}*` : "its founders")
    .replaceAll("{folk}", folk ?? "local");
}

/** 0233: "Founded by *Name* in 340 BCE", from the oldest holder, or the year alone. */
export function founderText(foundedYear: number, founder: string | null): string {
  return founder ? `By *${founder}*, ${formatYear(foundedYear)}` : formatYear(foundedYear);
}

/** 0218: the share of a work done by `year`, from its start to the year it is due, 0 to 1. */
export function workDone(start: number, finish: number, year: number): number {
  if (finish <= start) return year >= finish ? 1 : 0;
  return Math.min(1, Math.max(0, (year - start) / (finish - start)));
}
