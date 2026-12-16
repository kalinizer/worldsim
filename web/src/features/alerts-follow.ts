import type { Civ, HistoryEvent, Person, Settlement } from "../contract";
import { formatYear } from "../year";

/** Who is followed. A family is told apart by its name. */
export type Follow =
  | { kind: "civ"; id: number; name: string }
  | { kind: "city"; id: number; name: string }
  | { kind: "house"; name: string; civ: number };

/** The parts of the store that following reads. */
export interface Ground {
  civs: ReadonlyMap<number, Civ>;
  settlements: ReadonlyMap<number, Settlement>;
  persons: ReadonlyMap<number, Person>;
  /** The civ that owns a region now, or 0. */
  holder(region: number): number;
}

export interface Spot {
  x: number;
  y: number;
}

const alive = (civ: Civ | undefined): civ is Civ => civ !== undefined && civ.endedYear === null;

function capitalSpot(civ: Civ | undefined, ground: Ground): Spot | null {
  if (!alive(civ)) return null;
  const capital = ground.settlements.get(civ.capital);
  return capital ? { x: capital.x, y: capital.y } : null;
}

function livingMembers(house: string, ground: Ground): Person[] {
  return [...ground.persons.values()].filter((person) => person.house === house && person.diedYear === null);
}

/** The realm where a living member of the house rules, else where the first living member lives. */
export function houseRealm(follow: Extract<Follow, { kind: "house" }>, ground: Ground): number {
  const members = livingMembers(follow.name, ground);
  const ruling = members.find((person) => ground.civs.get(person.civ)?.ruler === person.id);
  return (ruling ?? members.sort((a, b) => a.id - b.id)[0])?.civ ?? 0;
}

/** Where the camera should look. Null when there is no place now. */
export function placeOf(follow: Follow, ground: Ground): Spot | null {
  if (follow.kind === "city") {
    const city = ground.settlements.get(follow.id);
    return city && city.endedYear === null ? { x: city.x, y: city.y } : null;
  }
  if (follow.kind === "civ") return capitalSpot(ground.civs.get(follow.id), ground);
  return capitalSpot(ground.civs.get(houseRealm(follow, ground)), ground);
}

/** The year it ended, or null while it goes on. A family with no known members is not ended. */
export function endedIn(follow: Follow, ground: Ground): number | null {
  if (follow.kind === "city") return ground.settlements.get(follow.id)?.endedYear ?? null;
  if (follow.kind === "civ") return ground.civs.get(follow.id)?.endedYear ?? null;
  const all = [...ground.persons.values()].filter((person) => person.house === follow.name);
  if (all.length === 0 || all.some((person) => person.diedYear === null)) return null;
  return Math.max(...all.map((person) => person.diedYear ?? 0));
}

/** The sentence for the end of the followed one. */
export function endText(follow: Follow, year: number): string {
  const when = formatYear(year);
  if (follow.kind === "house") return `The House of ${follow.name} died out in ${when}.`;
  if (follow.kind === "city") return `${follow.name} was lost in ${when}.`;
  return `${follow.name} fell in ${when}.`;
}

/** The realm that carries on: for a city its owner or the holder of its land, for a realm the holder of its old capital's land. */
export function successorOf(follow: Follow, ground: Ground): Follow | null {
  let civ: Civ | undefined;
  if (follow.kind === "house") civ = ground.civs.get(follow.civ);
  else {
    const old = follow.kind === "city" ? ground.settlements.get(follow.id) : ground.settlements.get(ground.civs.get(follow.id)?.capital ?? 0);
    civ = ground.civs.get(old && old.civ !== follow.id ? old.civ : 0);
    if (!alive(civ) && old) civ = ground.civs.get(ground.holder(old.region));
  }
  return alive(civ) && !(follow.kind === "civ" && civ.id === follow.id) ? { kind: "civ", id: civ.id, name: civ.name } : null;
}

/** Whether an event is about the followed one: it names the civ, or its text names the city or the house. */
export function involves(follow: Follow, event: HistoryEvent): boolean {
  if (follow.kind === "civ") return event.civs.includes(follow.id);
  return event.text.replaceAll("*", "").includes(follow.name);
}

/** Keeps the last few events about the followed one, newest last. */
export function remember(list: readonly HistoryEvent[], events: readonly HistoryEvent[], follow: Follow, limit = 4): HistoryEvent[] {
  const fresh = events.filter((event) => involves(follow, event) && !list.some((old) => old.id === event.id));
  return [...list, ...fresh].slice(-limit);
}

/** Positions of a glide: whole cells, easing out, ending exactly on the target. */
export function glideAt(from: Spot, to: Spot, t: number): Spot {
  if (t >= 1) return { x: Math.round(to.x), y: Math.round(to.y) };
  const eased = 1 - (1 - t) ** 3;
  return { x: Math.round(from.x + (to.x - from.x) * eased), y: Math.round(from.y + (to.y - from.y) * eased) };
}
