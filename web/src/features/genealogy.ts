import type { Person } from "../contract";
import { formatYear } from "../year";

/** Royal houses with at least one member, in the order their first member was born. */
export function housesOf(persons: Iterable<Person>): string[] {
  const first = new Map<string, number>();
  for (const person of persons) {
    if (!person.house) continue;
    const born = first.get(person.house);
    if (born === undefined || person.bornYear < born) first.set(person.house, person.bornYear);
  }
  return [...first.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([house]) => house);
}

function lifeText(person: Person): string {
  const end = person.diedYear === null ? "" : formatYear(person.diedYear);
  return `${formatYear(person.bornYear)} to ${end || "now"}`;
}

/** One house as an indented family tree: children under their parents, oldest first. */
export function houseText(persons: Iterable<Person>, house: string): string {
  const members = [...persons].filter((person) => person.house === house).sort((a, b) => a.bornYear - b.bornYear || a.id - b.id);
  const ids = new Set(members.map((person) => person.id));
  const children = new Map<number, Person[]>();
  const roots: Person[] = [];
  for (const person of members) {
    if (person.parent && ids.has(person.parent)) {
      const list = children.get(person.parent) ?? [];
      list.push(person);
      children.set(person.parent, list);
    } else {
      roots.push(person);
    }
  }
  const lines = [`House of ${house}`];
  const walk = (person: Person, depth: number): void => {
    const note = person.note ? `, ${person.note}` : "";
    lines.push(`${"  ".repeat(depth + 1)}${person.name} (${lifeText(person)})${note}`);
    for (const child of children.get(person.id) ?? []) walk(child, depth + 1);
  };
  for (const root of roots) walk(root, 0);
  return lines.join("\n") + "\n";
}

/** Every house, one after another. */
export function genealogyText(persons: Iterable<Person>): string {
  const all = [...persons];
  return housesOf(all).map((house) => houseText(all, house)).join("\n");
}
