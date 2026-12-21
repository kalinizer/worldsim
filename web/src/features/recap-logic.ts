import type { Changes, Civ, Faith, Folk, HistoryEvent, Lands, Person, Settlement, Site, Stat } from "../contract";
import { SITE } from "../contract";
import { formatYear } from "../year";

/** History is told to 2,500 CE. From then on the recap is the ending. */
export const END_YEAR = 2500;
const WAR = 0;
const DISASTER = 6;
const DISCOVERY = 3;
const MIN_SETTLED = 12;

export interface Peak {
  value: number;
  year: number;
}

export interface Reign {
  civ: number;
  ruler: number;
  from: number;
  to: number | null;
  /** The throne was already taken when the page first saw the realm, so the start is a guess. */
  approx: boolean;
  startPeople: number;
  endPeople: number;
}

export interface Lead {
  civ: number;
  from: number;
  to: number;
}

/** What only the passing years can tell: peaks, reigns and who led. Fed once per year, never scanned again. */
export class Tracker {
  readonly peopleAt = new Map<number, Peak>();
  readonly landAt = new Map<number, Peak>();
  readonly shareAt = new Map<number, Peak>();
  readonly stageAt = new Map<number, number>();
  readonly cityAt = new Map<number, Peak>();
  readonly followersAt = new Map<number, Peak>();
  readonly reigns: Reign[] = [];
  /** Who had the most people, once a decade. */
  readonly strip: { year: number; civ: number }[] = [];
  readonly #open = new Map<number, Reign>();
  #sampled = Number.NEGATIVE_INFINITY;
  readonly #seen = new Set<number>();

  /** `minSettled`: fewer settled regions than this and a share of them says nothing. */
  constructor(private readonly minSettled = MIN_SETTLED) {}

  /** One year of news. `leader` finds the realm with the most people, or 0. It runs once a decade. */
  feed(changes: Changes, lands: Lands, leader: () => number): void {
    for (const civ of changes.civs) this.#civ(civ, changes.year);
    for (const town of changes.settlements) raise(this.cityAt, town.id, town.population, changes.year);
    const decade = Math.floor(changes.year / 10);
    if (decade > this.#sampled) {
      this.#sampled = decade;
      this.#sample(changes.year, lands, leader());
    }
  }

  #civ(civ: Civ, year: number): void {
    raise(this.peopleAt, civ.id, civ.population, year);
    if (civ.stage > (this.stageAt.get(civ.id) ?? 0)) this.stageAt.set(civ.id, civ.stage);
    const open = this.#open.get(civ.id);
    const over = civ.endedYear !== null;
    if (open && (over || civ.ruler !== open.ruler)) {
      open.to = civ.endedYear ?? year;
      open.endPeople = civ.population;
      this.#open.delete(civ.id);
    }
    if (open && !over && civ.ruler === open.ruler) {
      open.endPeople = civ.population;
      return;
    }
    if (over || civ.ruler === 0) return;
    const reign: Reign = { civ: civ.id, ruler: civ.ruler, from: year, to: null, approx: !this.#seen.has(civ.id) && year > civ.foundedYear + 1, startPeople: civ.population, endPeople: civ.population };
    this.#seen.add(civ.id);
    this.#open.set(civ.id, reign);
    this.reigns.push(reign);
  }

  #sample(year: number, lands: Lands, leader: number): void {
    const held = new Map<number, number>();
    const followers = new Map<number, number>();
    let owned = 0;
    for (let region = 1; region < lands.owner.length; region++) {
      const owner = lands.owner[region]!;
      if (owner) {
        held.set(owner, (held.get(owner) ?? 0) + 1);
        owned++;
      }
      const faith = lands.faith[region]!;
      if (faith) followers.set(faith, (followers.get(faith) ?? 0) + lands.population[region]!);
    }
    for (const [civ, regions] of held) {
      raise(this.landAt, civ, regions, year);
      // With only a few regions settled, holding all of them says nothing.
      if (owned >= this.minSettled) raise(this.shareAt, civ, regions / owned, year);
    }
    for (const [faith, people] of followers) raise(this.followersAt, faith, people, year);
    if (leader) this.strip.push({ year, civ: leader });
  }

  /** The strip as runs: one entry for each stretch where the same realm stayed on top. */
  leads(): Lead[] {
    const runs: Lead[] = [];
    for (const { year, civ } of this.strip) {
      const last = runs.at(-1);
      if (last && last.civ === civ) last.to = year;
      else runs.push({ civ, from: year, to: year });
    }
    return runs;
  }
}

function raise(peaks: Map<number, Peak>, id: number, value: number, year: number): void {
  const old = peaks.get(id);
  if (!old || value > old.value) peaks.set(id, { value, year });
}

/** Everything the recap reads. The store has all of it. */
export interface Records {
  readonly year: number;
  readonly worldName: string;
  readonly seed: number;
  readonly civs: ReadonlyMap<number, Civ>;
  readonly settlements: ReadonlyMap<number, Settlement>;
  readonly persons: ReadonlyMap<number, Person>;
  readonly faiths: ReadonlyMap<number, Faith>;
  readonly folks: ReadonlyMap<number, Folk>;
  readonly sites: ReadonlyMap<number, Site>;
  readonly events: readonly HistoryEvent[];
  readonly stats: readonly Stat[];
  readonly tracker: Tracker;
}

/** What a click on an award should open. */
export type Target = { kind: "civ" | "city" | "person" | "event"; id: number } | null;

export interface Award {
  id: string;
  title: string;
  /** Who or what won. */
  headline: string;
  detail: string;
  target: Target;
}

export interface Peace {
  rating: number;
  word: string;
  lines: string[];
}

export interface Snapshot {
  seed: number;
  name: string;
  year: number;
  realms: number;
  rating: number;
  peakRegions: number;
  topName: string;
}

export interface Recap {
  ended: boolean;
  awards: Award[];
  leads: Lead[];
  turning: { text: string; target: Target } | null;
  peace: Peace | null;
  /** 0869: how much story the world has told, to pick seeds worth sharing. */
  story: { score: number; word: string };
  facts: string[];
  /** 0378: the hall of fame of discoveries: who first knew each thing, oldest first. */
  firsts: First[];
  /** 0843: the hall of shame: rulers remembered as cruel and the longest droughts. */
  shame: Shame[];
  tongues: string;
  summary: string[];
  snapshot: Snapshot;
}

export interface First {
  year: number;
  realm: string;
  /** What was learned, from the event's own words. */
  text: string;
  event: number;
}

export interface Shame {
  label: string;
  text: string;
  target: Target;
}

/** 0843: up to three rulers remembered as cruel, newest first, and the three longest droughts. */
export function hallOfShame(records: Pick<Records, "events" | "civs" | "persons">): Shame[] {
  const cruel = [...records.persons.values()]
    .filter((p) => p.note.includes("called the Cruel"))
    .sort((a, b) => b.bornYear - a.bornYear || b.id - a.id)
    .slice(0, 3)
    .map((p): Shame => ({ label: "Cruel ruler", text: `${personName(p)} of ${civName(records as Records, p.civ)}`, target: { kind: "person", id: p.id } }));
  const length = (event: HistoryEvent): number => Number(/^rain failed for (\d+) years$/.exec(event.why ?? "")?.[1] ?? 0);
  const droughts = records.events
    .filter((event) => length(event) > 0)
    .sort((a, b) => length(b) - length(a) || b.importance - a.importance || a.year - b.year)
    .slice(0, 3)
    .map((event): Shame => ({ label: `Drought of ${length(event)} years`, text: `${formatYear(event.year)}: ${event.text.replaceAll("*", "")}`, target: { kind: "event", id: event.id } }));
  return [...cruel, ...droughts];
}

/** How many firsts the hall lists: the oldest ones, which matter most. */
export const FIRSTS = 12;

/** 0378: every "first to" discovery the world marked, oldest first. */
export function hallOfFirsts(records: Pick<Records, "events" | "civs">): First[] {
  return records.events
    .filter((event) => event.type === DISCOVERY && event.epoch)
    .slice(0, FIRSTS)
    .map((event) => ({
      year: event.year,
      realm: event.civs[0] !== undefined ? (records.civs.get(event.civs[0])?.name ?? "an unknown realm") : "No one knows who",
      text: event.text.replaceAll("*", ""),
      event: event.id,
    }));
}

export const personName = (person: Person): string => (person.house ? `${person.name} ${person.house}` : person.name);
const civName = (records: Records, id: number): string => records.civs.get(id)?.name ?? "an unknown realm";
const years = (count: number): string => `${count.toLocaleString("en-US")} ${count === 1 ? "year" : "years"}`;

/** Names between asterisks, counted over all events. */
export function mentions(events: readonly HistoryEvent[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const event of events) {
    const seen = new Set<string>();
    event.text.split("*").forEach((part, index) => {
      if (index % 2 === 1 && !seen.has(part)) {
        seen.add(part);
        counts.set(part, (counts.get(part) ?? 0) + 1);
      }
    });
  }
  return counts;
}

/** Whether a name belongs to exactly one record, so a count of it can be trusted. */
function uniqueNames<T>(items: Iterable<T>, name: (item: T) => string[]): Map<string, T | null> {
  const map = new Map<string, T | null>();
  for (const item of items) {
    for (const key of name(item)) map.set(key, map.has(key) ? null : item);
  }
  return map;
}

/** The realm that held the most land at its height. */
function mightiest(records: Records): Award | null {
  let best: { id: number; regions: number; people: number } | null = null;
  for (const [id, land] of records.tracker.landAt) {
    const people = records.tracker.peopleAt.get(id)?.value ?? 0;
    if (!records.civs.has(id) || (records.tracker.stageAt.get(id) ?? 0) < 1) continue;
    if (!best || land.value > best.regions || (land.value === best.regions && people > best.people)) best = { id, regions: land.value, people };
  }
  if (!best) return null;
  const civ = records.civs.get(best.id)!;
  const land = records.tracker.landAt.get(best.id)!;
  const share = Math.round((records.tracker.shareAt.get(best.id)?.value ?? 0) * 100);
  const fate = civ.endedYear === null ? "It still stands." : `It ended in ${formatYear(civ.endedYear)}.`;
  return {
    id: "empire",
    title: "Biggest empire",
    headline: civ.name,
    detail: `Held ${best.regions} regions, ${share}% of the settled land, in ${formatYear(land.year)}. ${fate}`,
    target: { kind: "civ", id: civ.id },
  };
}

/** The house whose rulers sat on thrones for the longest stretch. */
function dynasty(records: Records): Award | null {
  const houses = new Map<string, { from: number; to: number; rulers: number; civ: number }>();
  for (const person of records.persons.values()) {
    if (person.kind !== 0 || !person.house) continue;
    const to = person.diedYear ?? records.year;
    const old = houses.get(person.house);
    if (old) {
      old.from = Math.min(old.from, person.bornYear);
      old.to = Math.max(old.to, to);
      old.rulers++;
    } else houses.set(person.house, { from: person.bornYear, to, rulers: 1, civ: person.civ });
  }
  let best: [string, { from: number; to: number; rulers: number; civ: number }] | null = null;
  for (const entry of [...houses].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (entry[1].rulers < 2) continue;
    if (!best || entry[1].to - entry[1].from > best[1].to - best[1].from) best = entry;
  }
  if (!best) return null;
  const [name, house] = best;
  return {
    id: "dynasty",
    title: "Longest dynasty",
    headline: `House ${name}`,
    detail: `${house.rulers} rulers over ${years(house.to - house.from)}, from ${formatYear(house.from)} to ${house.to === records.year ? "today" : formatYear(house.to)}, mostly in ${civName(records, house.civ)}.`,
    target: { kind: "civ", id: house.civ },
  };
}

function oldestCity(records: Records): Award | null {
  let best: Settlement | null = null;
  // A camp is not a city, so villages and up are preferred while any stand.
  const grown = [...records.settlements.values()].some((town) => town.endedYear === null && town.size >= 1);
  for (const town of records.settlements.values()) {
    if (town.endedYear !== null || (grown && town.size < 1)) continue;
    if (!best || town.foundedYear < best.foundedYear || (town.foundedYear === best.foundedYear && town.id < best.id)) best = town;
  }
  if (!best) return null;
  return {
    id: "oldest",
    title: "Oldest city still standing",
    headline: best.name,
    detail: `Founded in ${formatYear(best.foundedYear)}${records.year > best.foundedYear ? `, ${years(records.year - best.foundedYear)} ago` : ""}, and under ${civName(records, best.civ)} now.`,
    target: { kind: "city", id: best.id },
  };
}

/** Cities named in the most war reports. A name that two towns share is left out, since the count could be either. */
function contested(records: Records): Award | null {
  const names = uniqueNames(records.settlements.values(), (town) => [town.name]);
  const counts = new Map<string, number>();
  for (const event of records.events) {
    if (event.type !== WAR) continue;
    for (const [name, count] of mentions([event])) if (names.get(name)) counts.set(name, (counts.get(name) ?? 0) + count);
  }
  let best: [string, number] | null = null;
  for (const entry of [...counts].sort(([a], [b]) => (a < b ? -1 : 1))) if (!best || entry[1] > best[1]) best = entry;
  if (!best || best[1] < 2) return null;
  const town = names.get(best[0])!;
  return {
    id: "contested",
    title: "Most fought-over city",
    headline: town.name,
    detail: `Named in ${best[1]} war reports. ${town.endedYear === null ? "It still stands." : `It was lost in ${formatYear(town.endedYear)}.`}`,
    target: { kind: "city", id: town.id },
  };
}

/** The person named in the most events. */
function famous(records: Records): Award | null {
  const counts = mentions(records.events);
  const names = uniqueNames(records.persons.values(), (person) => [personName(person), person.name]);
  let best: { person: Person; count: number } | null = null;
  for (const [name, person] of [...names].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const count = counts.get(name) ?? 0;
    if (!person || count < 2) continue;
    if (!best || count > best.count || (count === best.count && person.id < best.person.id)) best = { person, count };
  }
  if (!best) return null;
  const { person, count } = best;
  return {
    id: "famous",
    title: "Most famous person",
    headline: personName(person),
    detail: `Named in ${count} events, from ${civName(records, person.civ)}${person.note ? `, ${person.note}${person.note.endsWith(".") ? "" : "."}` : "."}`,
    target: { kind: "person", id: person.id },
  };
}

/** A reign counts as bad by how much of the people it lost, and an end of the realm counts as losing all of them. */
export function reignLoss(reign: Reign, ended: boolean): number {
  if (reign.startPeople < 500) return 0;
  return ended ? 1 : Math.max(0, 1 - reign.endPeople / reign.startPeople);
}

function worstRuler(records: Records): Award | null {
  let best: { reign: Reign; loss: number } | null = null;
  for (const reign of records.tracker.reigns) {
    if (reign.to === null && records.civs.get(reign.civ)?.endedYear === null) continue;
    const ended = records.civs.get(reign.civ)?.endedYear === reign.to;
    const loss = reignLoss(reign, ended);
    if (loss > (best?.loss ?? 0.2)) best = { reign, loss };
  }
  if (!best) return null;
  const person = records.persons.get(best.reign.ruler);
  const civ = civName(records, best.reign.civ);
  const fate = records.civs.get(best.reign.civ)?.endedYear === best.reign.to ? `and ${civ} ended` : `and ${civ} lost ${Math.round(best.loss * 100)}% of its people`;
  return {
    id: "worst",
    title: "Worst ruler",
    headline: person ? personName(person) : "A ruler no one wrote down",
    detail: `Ruled ${civ} from ${formatYear(best.reign.from)} to ${formatYear(best.reign.to ?? records.year)}, ${fate}.`,
    target: person ? { kind: "person", id: person.id } : { kind: "civ", id: best.reign.civ },
  };
}

function shortestReign(records: Records): Award | null {
  let best: Reign | null = null;
  for (const reign of records.tracker.reigns) {
    if (reign.to === null || reign.approx) continue;
    const span = reign.to - reign.from;
    if (span < 1) continue;
    if (!best || span < best.to! - best.from) best = reign;
  }
  if (!best) return null;
  const person = records.persons.get(best.ruler);
  return {
    id: "shortest",
    title: "Shortest reign",
    headline: person ? personName(person) : "A ruler no one wrote down",
    detail: `Held ${civName(records, best.civ)} for ${years(best.to! - best.from)}, from ${formatYear(best.from)}.`,
    target: person ? { kind: "person", id: person.id } : { kind: "civ", id: best.civ },
  };
}

/** The realm that lived through the most disasters and still stands. */
function luckiest(records: Records): Award | null {
  const counts = new Map<number, number>();
  for (const event of records.events) {
    if (event.type !== DISASTER) continue;
    for (const id of new Set(event.civs)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  let best: { civ: Civ; count: number } | null = null;
  for (const [id, count] of [...counts].sort(([a], [b]) => a - b)) {
    const civ = records.civs.get(id);
    if (!civ || civ.endedYear !== null || (records.tracker.stageAt.get(id) ?? civ.stage) < 1) continue;
    if (!best || count > best.count) best = { civ, count };
  }
  if (!best) return null;
  return {
    id: "lucky",
    title: "Luckiest civilization",
    headline: best.civ.name,
    detail: `Came through ${best.count} disasters and still stands, ${years(records.year - best.civ.foundedYear)} after its founding.`,
    target: { kind: "civ", id: best.civ.id },
  };
}

/** Two realms with the longest stretch between their first and last war report. */
function grudge(records: Records): Award | null {
  const pairs = new Map<string, { a: number; b: number; first: number; last: number; reports: number }>();
  for (const event of records.events) {
    // With three civs named, a friend joined in, and the pair is not clear.
    if (event.type !== WAR || event.civs.length !== 2) continue;
    const [a, b] = event.civs[0]! < event.civs[1]! ? [event.civs[0]!, event.civs[1]!] : [event.civs[1]!, event.civs[0]!];
    const key = `${a}:${b}`;
    const old = pairs.get(key);
    if (old) {
      old.last = Math.max(old.last, event.year);
      old.first = Math.min(old.first, event.year);
      old.reports++;
    } else pairs.set(key, { a, b, first: event.year, last: event.year, reports: 1 });
  }
  let best: { a: number; b: number; first: number; last: number; reports: number } | null = null;
  for (const pair of pairs.values()) {
    if (pair.reports < 2 || pair.last === pair.first) continue;
    if (!best || pair.last - pair.first > best.last - best.first) best = pair;
  }
  if (!best) return null;
  return {
    id: "grudge",
    title: "Longest grudge",
    headline: `${civName(records, best.a)} and ${civName(records, best.b)}`,
    detail: `${best.reports} war reports between ${formatYear(best.first)} and ${formatYear(best.last)}, ${years(best.last - best.first)} apart.`,
    target: { kind: "civ", id: best.a },
  };
}

/** The first world-changing discovery, and the realm that made it. */
function firsts(records: Records): Award | null {
  const first = records.events.find((event) => event.epoch && event.type === DISCOVERY);
  if (!first) return null;
  const others = records.events.filter((event) => event.epoch && event !== first).length;
  return {
    id: "invention",
    title: "First great discovery",
    headline: first.civs[0] !== undefined ? civName(records, first.civs[0]) : "No one knows who",
    detail: `${first.text.replaceAll("*", "")} The world later marked ${others} other turning points.`,
    target: { kind: "event", id: first.id },
  };
}

/** The realm that held the biggest share of the world and then fell. */
function almost(records: Records): Award | null {
  let best: { civ: Civ; share: Peak } | null = null;
  for (const [id, share] of records.tracker.shareAt) {
    const civ = records.civs.get(id);
    if (!civ || civ.endedYear === null || (records.tracker.stageAt.get(id) ?? 0) < 1) continue;
    if (!best || share.value > best.share.value) best = { civ, share };
  }
  if (!best) return null;
  const capital = records.settlements.get(best.civ.capital);
  const percent = Math.round(best.share.value * 100);
  return {
    id: "almost",
    title: capital ? "The city that almost ruled the world" : "The realm that almost ruled the world",
    headline: capital?.name ?? best.civ.name,
    detail: `${capital ? `Capital of ${best.civ.name}, which` : "It"} held ${percent}% of the settled land in ${formatYear(best.share.year)} and fell in ${formatYear(best.civ.endedYear!)}.`,
    target: capital ? { kind: "city", id: capital.id } : { kind: "civ", id: best.civ.id },
  };
}

function biggestFaith(records: Records): Award | null {
  let best: { faith: Faith; peak: Peak } | null = null;
  for (const [id, peak] of records.tracker.followersAt) {
    const faith = records.faiths.get(id);
    if (faith && (!best || peak.value > best.peak.value)) best = { faith, peak };
  }
  if (!best) return null;
  const founder = records.persons.get(best.faith.founder);
  return {
    id: "faith",
    title: "Biggest religion",
    headline: best.faith.name,
    detail: `At most ${best.peak.value.toLocaleString("en-US")} followers, in ${formatYear(best.peak.year)}. Founded in ${formatYear(best.faith.foundedYear)}${founder ? ` by ${personName(founder)}` : ""}. ${best.faith.endedYear === null ? "It lives on." : `It died out in ${formatYear(best.faith.endedYear)}.`}`,
    target: founder ? { kind: "person", id: founder.id } : null,
  };
}

/** A line about the languages, or an empty string when no peoples were named. */
export function tongues(folks: Iterable<Folk>): string {
  const all = [...folks];
  if (all.length === 0) return "";
  const lost = all.filter((folk) => folk.endedYear !== null).sort((a, b) => a.endedYear! - b.endedYear! || a.id - b.id);
  const last = lost.at(-1);
  const tail = last ? ` The last to go silent was ${last.language || last.name}, in ${formatYear(last.endedYear!)}.` : "";
  return `${all.length} peoples spoke ${all.length} tongues. ${lost.length} ${lost.length === 1 ? "was" : "were"} lost.${tail}`;
}

/** Wars against realms, as a rating from 0 to 100: how few of the realms were at war across the decades. */
export function peaceRating(stats: readonly Stat[]): Peace | null {
  const seen = stats.filter((stat) => stat.civs > 0);
  if (seen.length < 3) return null;
  let strain = 0;
  const centuries = new Map<number, { wars: number; decades: number }>();
  for (const stat of seen) {
    strain += Math.min(1, stat.wars / Math.max(2, stat.civs));
    const century = Math.floor(stat.year / 100);
    const old = centuries.get(century) ?? { wars: 0, decades: 0 };
    old.wars += stat.wars;
    old.decades++;
    centuries.set(century, old);
  }
  const rating = Math.round(100 * (1 - strain / seen.length));
  const quiet = seen.filter((stat) => stat.wars === 0).length;
  const word = rating >= 85 ? "A gentle world" : rating >= 65 ? "Mostly peaceful" : rating >= 40 ? "A restless world" : "A world of wars";
  const lines = [`${quiet} of ${seen.length} decades passed with no war.`];
  const full = [...centuries].filter(([, c]) => c.decades >= 5).sort(([a], [b]) => a - b);
  if (full.length >= 2) {
    let calm = full[0]!;
    let hot = full[0]!;
    for (const entry of full) {
      if (entry[1].wars / entry[1].decades < calm[1].wars / calm[1].decades) calm = entry;
      if (entry[1].wars / entry[1].decades > hot[1].wars / hot[1].decades) hot = entry;
    }
    lines.push(`Calmest century: ${centuryRange(calm[0])}. Most warlike: ${centuryRange(hot[0])}.`);
  }
  return { rating, word, lines };
}

function centuryRange(century: number): string {
  return `${formatYear(century * 100)} to ${formatYear(century * 100 + 99)}`;
}

/** The last time the lead changed hands, and an event of that moment if there was one. */
export function turningPoint(leads: readonly Lead[], records: Records): Recap["turning"] {
  if (leads.length < 2) return null;
  const run = leads[leads.length - 1]!;
  const before = leads[leads.length - 2]!;
  const name = civName(records, run.civ);
  const near = records.events
    .filter((event) => event.major && event.civs.includes(run.civ) && Math.abs(event.year - run.from) <= 20)
    .sort((a, b) => Math.abs(a.year - run.from) - Math.abs(b.year - run.from) || a.id - b.id)[0];
  const text = `Around ${formatYear(run.from)}, ${name} took the lead from ${civName(records, before.civ)}. It was still ahead ${run.to === records.year ? "at the end" : `in ${formatYear(run.to)}`}, and the lead never changed hands again.`;
  return { text: near ? `${text} ${near.text.replaceAll("*", "")}` : text, target: near ? { kind: "event", id: near.id } : { kind: "civ", id: run.civ } };
}

/** Facts that are odd but true, in a fixed order of taste. The first five that the records support. */
/** 0718: the two biggest realms, by the most land each ever held, whose lives overlapped and that
 * never appear together in any event: no war, pact, trade or meeting. Null when every pair met. */
export function neverMet(records: Pick<Records, "events" | "civs" | "tracker">): [string, string] | null {
  const great = [...records.tracker.landAt]
    .filter(([, peak]) => peak.value >= 8)
    .sort((a, b) => b[1].value - a[1].value || a[0] - b[0])
    .slice(0, 8)
    .map(([id]) => records.civs.get(id))
    .filter((civ): civ is Civ => civ !== undefined);
  const met = new Set<string>();
  for (const event of records.events) {
    const civs = event.civs;
    for (let i = 0; i < civs.length; i++) for (let j = i + 1; j < civs.length; j++) met.add(`${Math.min(civs[i]!, civs[j]!)}-${Math.max(civs[i]!, civs[j]!)}`);
  }
  const end = (civ: Civ) => civ.endedYear ?? Number.MAX_SAFE_INTEGER;
  for (let i = 0; i < great.length; i++) {
    for (let j = i + 1; j < great.length; j++) {
      const [a, b] = [great[i]!, great[j]!];
      const overlap = Math.min(end(a), end(b)) - Math.max(a.foundedYear, b.foundedYear) >= 100;
      if (overlap && !met.has(`${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`)) return [a.name, b.name];
    }
  }
  return null;
}

export function strangeFacts(records: Records): string[] {
  const facts: string[] = [];
  const civs = [...records.civs.values()].sort((a, b) => a.id - b.id);
  const realms = civs.filter((civ) => (records.tracker.stageAt.get(civ.id) ?? 0) >= 1);

  let brief: Civ | null = null;
  for (const civ of realms) if (civ.endedYear !== null && civ.endedYear > civ.foundedYear && (!brief || civ.endedYear - civ.foundedYear < brief.endedYear! - brief.foundedYear)) brief = civ;
  if (brief) facts.push(`${brief.name} was a realm for only ${years(brief.endedYear! - brief.foundedYear)}.`);

  let renamed: Settlement | null = null;
  for (const town of records.settlements.values()) if (town.formerNames.length >= 2 && (!renamed || town.formerNames.length > renamed.formerNames.length)) renamed = town;
  if (renamed) facts.push(`${renamed.name} has had ${renamed.formerNames.length + 1} names, once ${renamed.formerNames[0]}.`);

  let big: { town: Settlement; peak: Peak } | null = null;
  for (const [id, peak] of records.tracker.cityAt) {
    const town = records.settlements.get(id);
    if (town && (!big || peak.value > big.peak.value)) big = { town, peak };
  }
  if (big && big.peak.value > 0) facts.push(`The biggest city ever was ${big.town.name}, with ${big.peak.value.toLocaleString("en-US")} people in ${formatYear(big.peak.year)}.`);

  let old: Person | null = null;
  for (const person of records.persons.values()) {
    if (person.diedYear !== null && (!old || person.diedYear - person.bornYear > old.diedYear! - old.bornYear)) old = person;
  }
  if (old && old.diedYear! - old.bornYear >= 60) facts.push(`${personName(old)} lived ${years(old.diedYear! - old.bornYear)}, the longest life on record.`);

  const outlived = [...records.faiths.values()].find((faith) => {
    const founder = records.persons.get(faith.founder);
    const home = founder && records.civs.get(founder.civ);
    return faith.endedYear === null && home?.endedYear !== null && home?.endedYear !== undefined;
  });
  if (outlived) facts.push(`${outlived.name} outlived the realm that gave it birth.`);

  // 0718: two great realms of the same time that never once appear in the same event.
  const apart = neverMet(records);
  if (apart) facts.push(`${apart[0]} and ${apart[1]} both grew great, yet never met.`);

  const perYear = new Map<number, number>();
  for (const event of records.events) perYear.set(event.year, (perYear.get(event.year) ?? 0) + 1);
  const busy = [...perYear].sort(([ya, a], [yb, b]) => b - a || ya - yb)[0];
  if (busy && busy[1] >= 4) facts.push(`${formatYear(busy[0])} was the busiest year, with ${busy[1]} events.`);

  const ruins = [...records.sites.values()].filter((site) => site.kind === SITE.ruin).length;
  if (ruins >= 2) facts.push(`${ruins} ruins now lie where realms once stood.`);

  const reigns = records.tracker.reigns.filter((reign) => reign.to !== null && !reign.approx);
  const long = reigns.sort((a, b) => b.to! - b.from - (a.to! - a.from) || a.from - b.from)[0];
  if (long && long.to! - long.from >= 40) {
    const person = records.persons.get(long.ruler);
    facts.push(`${person ? personName(person) : "One ruler"} reigned over ${civName(records, long.civ)} for ${years(long.to! - long.from)}.`);
  }

  const lost = [...records.folks.values()].filter((folk) => folk.endedYear !== null).sort((a, b) => b.endedYear! - b.foundedYear - (a.endedYear! - a.foundedYear) || a.id - b.id)[0];
  if (lost) facts.push(`The ${lost.name} spoke ${lost.language || "their own tongue"} for ${years(lost.endedYear! - lost.foundedYear)} before it fell silent.`);

  return facts.slice(0, 5);
}

/** A few plain lines about the whole history. */
export function summaryLines(records: Records, awards: readonly Award[], peace: Peace | null, ended: boolean): string[] {
  const realms = [...records.civs.values()].filter((civ) => (records.tracker.stageAt.get(civ.id) ?? 0) >= 1);
  const standing = realms.filter((civ) => civ.endedYear === null);
  const first = records.stats[0]?.year ?? records.events[0]?.year ?? records.year;
  const lines = [`${records.worldName}, ${ended ? "from" : "so far, from"} ${formatYear(first)} to ${formatYear(records.year)}: ${realms.length} realms rose, ${realms.length - standing.length} fell and ${standing.length} stand.`];
  const get = (id: string): Award | undefined => awards.find((award) => award.id === id);
  const big = get("empire");
  if (big) lines.push(`The biggest empire was ${big.headline}. ${big.detail}`);
  const grudge = get("grudge");
  if (grudge) lines.push(`The longest grudge was between ${grudge.headline}.`);
  if (peace) lines.push(`Peace rating ${peace.rating} out of 100: ${peace.word.toLowerCase()}.`);
  return lines;
}

/** 0869: how much story a world has told, 0 to 100, to help pick seeds worth sharing: turning
 * points, great events, realms that rose and fell, named battles and new faiths, each capped so no
 * one kind fills the score. */
export function storyScore(records: Pick<Records, "events" | "civs" | "faiths">): { score: number; word: string } {
  const epochs = records.events.filter((e) => e.epoch).length;
  const major = records.events.filter((e) => e.major).length;
  const fallen = [...records.civs.values()].filter((c) => c.endedYear !== null && c.stage > 0).length;
  const battles = records.events.filter((e) => /Battle of|Siege of|Fall of/.test(e.text)).length;
  const faiths = records.faiths.size;
  const score = Math.round(Math.min(25, epochs * 2) + Math.min(25, major / 4) + Math.min(20, fallen * 2) + Math.min(15, battles / 2) + Math.min(15, faiths * 1.5));
  const word = score >= 80 ? "An epic" : score >= 60 ? "A rich tale" : score >= 35 ? "A good story" : score >= 15 ? "A quiet world" : "Barely begun";
  return { score, word };
}

export function recap(records: Records): Recap {
  const ended = records.year >= END_YEAR;
  const awards = [mightiest, almost, dynasty, oldestCity, contested, famous, worstRuler, shortestReign, luckiest, grudge, firsts, biggestFaith]
    .map((make) => make(records))
    .filter((award): award is Award => award !== null);
  const leads = records.tracker.leads();
  const peace = peaceRating(records.stats);
  const top = awards.find((award) => award.id === "empire");
  return {
    ended,
    awards,
    leads,
    turning: turningPoint(leads, records),
    peace,
    story: storyScore(records),
    facts: strangeFacts(records),
    firsts: hallOfFirsts(records),
    shame: hallOfShame(records),
    tongues: tongues(records.folks.values()),
    summary: summaryLines(records, awards, peace, ended),
    snapshot: {
      seed: records.seed,
      name: records.worldName,
      year: records.year,
      realms: [...records.civs.values()].filter((civ) => (records.tracker.stageAt.get(civ.id) ?? 0) >= 1).length,
      rating: peace?.rating ?? -1,
      peakRegions: top ? (records.tracker.landAt.get((top.target as { id: number }).id)?.value ?? 0) : 0,
      topName: top?.headline ?? "",
    },
  };
}

/** The last two worlds that were recapped, newest first. */
const KEY = "recap-worlds";

export function loadWorlds(storage: Pick<Storage, "getItem"> | null = safeStorage()): Snapshot[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (one): one is Snapshot => typeof one === "object" && one !== null && typeof (one as Snapshot).seed === "number" && typeof (one as Snapshot).name === "string" && typeof (one as Snapshot).rating === "number",
    );
  } catch {
    return [];
  }
}

/** Puts this world first and keeps one other. Returns the list that was saved. */
export function saveWorld(now: Snapshot, storage: Pick<Storage, "getItem" | "setItem"> | null = safeStorage()): Snapshot[] {
  const list = [now, ...loadWorlds(storage).filter((one) => one.seed !== now.seed)].slice(0, 2);
  try {
    storage?.setItem(KEY, JSON.stringify(list));
  } catch {
    // Without storage the comparison simply has nothing to show.
  }
  return list;
}

/** Lines that set this world against the last one that was watched. Empty when there is none. */
export function compare(now: Snapshot, before: Snapshot | undefined): string[] {
  if (!before || before.seed === now.seed) return [];
  const lines = [`Against ${before.name} (seed ${before.seed}), recapped at ${formatYear(before.year)}:`];
  if (before.rating >= 0 && now.rating >= 0) {
    const gap = now.rating - before.rating;
    lines.push(gap === 0 ? "Just as peaceful." : `${Math.abs(gap)} points ${gap > 0 ? "more" : "less"} peaceful (${now.rating} against ${before.rating}).`);
  }
  if (before.realms > 0) lines.push(`${now.realms} realms rose, against ${before.realms}.`);
  if (before.peakRegions > 0 && now.peakRegions > 0) lines.push(`The biggest empire held ${now.peakRegions} regions, against ${before.peakRegions}.`);
  return lines;
}

function safeStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
