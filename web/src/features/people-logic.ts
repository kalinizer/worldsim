import type { Person } from "../contract";
import { PERSON_KINDS } from "../ui/text";

export const NO_ONE_YET = "No one has made a name yet.";
export const NO_RULERS_YET = "No realm has a ruler yet.";
export const PAGE = 50;
export const TREE_LIMIT = 200;

export interface Reign {
  civ: number;
  from: number;
  to: number | null;
  /** The ruler was already on the throne when we first looked. */
  approx: boolean;
}

export interface HouseRow {
  name: string;
  members: number;
  rulers: number;
  from: number;
  to: number;
  civ: number;
  alive: boolean;
}

export const fullName = (person: Person): string => (person.house ? `${person.name} ${person.house}` : person.name);
export const kindName = (kind: number): string => PERSON_KINDS[kind] ?? PERSON_KINDS[0];

/** Everything about the persons, kept up to date from the changes. Never scanned per frame. */
export class PeopleIndex {
  readonly byId = new Map<number, Person>();
  readonly children = new Map<number, number[]>();
  readonly houses = new Map<string, number[]>();
  readonly rulers = new Set<number>();
  readonly reigns = new Map<number, Reign>();
  readonly #open = new Map<number, number>();
  readonly #all: number[] = [];
  #sorted = true;
  #housesAt = -1;
  #houseRows: HouseRow[] = [];
  version = 0;

  add(person: Person): void {
    if (!this.byId.has(person.id)) {
      if (this.#all.length && this.#all[this.#all.length - 1]! > person.id) this.#sorted = false;
      this.#all.push(person.id);
      if (person.parent) {
        const list = this.children.get(person.parent);
        if (list) list.push(person.id);
        else this.children.set(person.parent, [person.id]);
      }
      if (person.house) {
        const list = this.houses.get(person.house);
        if (list) list.push(person.id);
        else this.houses.set(person.house, [person.id]);
      }
    }
    this.byId.set(person.id, person);
    if (person.kind === 0) this.rulers.add(person.id);
    this.version++;
  }

  /** Ids, oldest first. */
  ids(): readonly number[] {
    if (!this.#sorted) {
      this.#all.sort((a, b) => a - b);
      this.#sorted = true;
    }
    return this.#all;
  }

  get size(): number {
    return this.#all.length;
  }

  /** A civ's ruler as seen this year. Starts and ends reigns. */
  noteRuler(civ: number, ruler: number, year: number, first: boolean): void {
    const current = this.#open.get(civ) ?? 0;
    if (current === ruler) return;
    const old = this.reigns.get(current);
    if (current && old && old.to === null) old.to = year;
    if (ruler) {
      this.#open.set(civ, ruler);
      this.rulers.add(ruler);
      this.reigns.set(ruler, { civ, from: year, to: null, approx: first });
    } else this.#open.delete(civ);
    this.version++;
  }

  /** Great people: newest first, living first, with an optional kind and name filter. */
  great(kind: number, query: string): Person[] {
    const q = query.trim().toLowerCase();
    const found: Person[] = [];
    const ids = this.ids();
    for (let i = ids.length - 1; i >= 0; i--) {
      const person = this.byId.get(ids[i]!)!;
      if (kind >= 0 && person.kind !== kind) continue;
      if (q && !fullName(person).toLowerCase().includes(q)) continue;
      found.push(person);
    }
    return [...found.filter((p) => p.diedYear === null), ...found.filter((p) => p.diedYear !== null)];
  }

  houseRows(now: number): HouseRow[] {
    if (this.#housesAt === this.version) return this.#houseRows;
    const rows: HouseRow[] = [];
    for (const [name, ids] of this.houses) {
      const people = ids.map((id) => this.byId.get(id)!);
      const ruling = people.filter((p) => this.rulers.has(p.id));
      const base = ruling.length ? ruling : people;
      rows.push({
        name,
        members: people.length,
        rulers: ruling.length,
        from: Math.min(...base.map((p) => p.bornYear)),
        to: Math.max(...base.map((p) => p.diedYear ?? now)),
        civ: (ruling[0] ?? people[0]!).civ,
        alive: people.some((p) => p.diedYear === null),
      });
    }
    rows.sort((a, b) => b.rulers - a.rulers || b.to - b.from - (a.to - a.from) || b.members - a.members || a.name.localeCompare(b.name));
    this.#houseRows = rows;
    this.#housesAt = this.version;
    return rows;
  }
}

export const reignYears = (reign: Reign, now: number): number => Math.max(0, (reign.to ?? now) - reign.from);

export function reignText(civName: string, years: number, ongoing: boolean, approx: boolean): string {
  const n = years === 1 ? "1 year" : `${years} years`;
  if (!ongoing) return `Ruled *${civName}* for ${n}.`;
  if (approx) return `Has ruled *${civName}* for at least ${n}.`;
  return years === 0 ? `Came to the throne of *${civName}* this year.` : `Has ruled *${civName}* for ${n}.`;
}

export function ageOf(person: Person, now: number): number {
  return Math.max(0, (person.diedYear ?? now) - person.bornYear);
}

/** The core's note as a sentence. */
export function noteSentence(note: string): string {
  const text = note.trim();
  if (!text) return "";
  const first = text[0]!.toUpperCase() + text.slice(1);
  return /[.!?]$/.test(first) ? first : `${first}.`;
}

export interface TreeNode {
  id: number;
  gen: number;
  /** Column in slots, may be fractional. */
  x: number;
  parent: number;
  ruler: boolean;
}

export interface Tree {
  nodes: TreeNode[];
  width: number;
  generations: number;
  /** People left out because their branches have no rulers. */
  collapsed: number;
}

/** Lays a house out by generation. Missing or odd parent links make a person a root; loops cannot repeat anyone. */
export function buildTree(members: readonly Person[], rulers: ReadonlySet<number>, limit = TREE_LIMIT): Tree {
  const byId = new Map(members.map((p) => [p.id, p]));
  const parentOf = (p: Person): number => (p.parent && p.parent !== p.id && byId.has(p.parent) ? p.parent : 0);
  let keep = new Set(byId.keys());
  let collapsed = 0;
  if (keep.size > limit) {
    keep = new Set();
    for (const p of members) {
      if (!rulers.has(p.id)) continue;
      let cur: Person | undefined = p;
      for (let guard = 0; cur && !keep.has(cur.id) && guard < 1000; guard++) {
        keep.add(cur.id);
        const up: number = parentOf(cur);
        cur = up ? byId.get(up) : undefined;
      }
    }
    if (keep.size > limit) {
      const newest = [...keep].sort((a, b) => b - a).slice(0, limit);
      keep = new Set(newest);
    }
    collapsed = byId.size - keep.size;
  }
  const kids = new Map<number, number[]>();
  const roots: number[] = [];
  for (const id of [...keep].sort((a, b) => a - b)) {
    const up = parentOf(byId.get(id)!);
    if (up && keep.has(up)) {
      const list = kids.get(up);
      if (list) list.push(id);
      else kids.set(up, [id]);
    } else roots.push(id);
  }
  const nodes: TreeNode[] = [];
  const seen = new Set<number>();
  let slot = 0;
  let generations = 0;
  const place = (id: number, gen: number): number => {
    seen.add(id);
    generations = Math.max(generations, gen + 1);
    const node: TreeNode = { id, gen, x: 0, parent: parentOf(byId.get(id)!), ruler: rulers.has(id) };
    nodes.push(node);
    const below = (kids.get(id) ?? []).filter((k) => !seen.has(k));
    if (below.length === 0) node.x = slot++;
    else {
      const xs = below.map((k) => place(k, gen + 1));
      node.x = (xs[0]! + xs[xs.length - 1]!) / 2;
    }
    return node.x;
  };
  for (const id of roots) if (!seen.has(id)) place(id, 0);
  // Loops with no root: start them anywhere.
  for (const id of keep) if (!seen.has(id)) place(id, 0);
  return { nodes, width: Math.max(slot, 1), generations, collapsed };
}
