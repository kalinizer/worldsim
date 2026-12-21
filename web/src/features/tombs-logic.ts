import type { Person } from "../contract";

/** 0579: a tomb, 6x7: a small stone with a dark door. 1 ink, 2 paper, 3 stone. */
export const TOMB: readonly string[] = ["..11..", ".1331.", "133331", "131131", "131131", "133331", "111111"];

/** The most tombs on the map at once; the newest stay. */
export const MOST_TOMBS = 40;

/** Whether a person is famous enough for a tomb: conquerors, prophets and rulers the world gave a
 * byname. */
export function deservesTomb(person: Person): boolean {
  if (person.diedYear === null || person.region === 0) return false;
  if (person.kind === 1 || person.kind === 2) return true;
  return person.kind === 0 && /called the (?!Boy)/.test(person.note);
}

/** The tombs standing in a year: famous people who died by then, newest deaths first. */
export function tombsAt(persons: Iterable<Person>, year: number): Person[] {
  return [...persons]
    .filter((p) => deservesTomb(p) && p.diedYear! <= year)
    .sort((a, b) => b.diedYear! - a.diedYear! || a.id - b.id)
    .slice(0, MOST_TOMBS);
}
