import type { Civ, Lands, Settlement } from "../contract";

/** One snapshot per decade, stored as differences, with a full copy every KEY decades. */
const KEY = 10;
const PLANES = 6;
const NO_END = 2_147_483_647;

/** Population squeezed into 16 bits: exact below 2,048, then 11 significant bits. */
export function packPopulation(value: number): number {
  const p = Math.max(0, Math.min(Math.round(value), 0xffffffff));
  if (p < 2048) return p;
  const shift = 32 - Math.clz32(p) - 11;
  return 2048 + ((shift - 1) << 10) + ((p >>> shift) - 1024);
}

export function unpackPopulation(code: number): number {
  if (code < 2048) return code;
  const rest = code - 2048;
  return (1024 + (rest & 1023)) * 2 ** ((rest >> 10) + 1);
}

export const decadeOf = (year: number): number => Math.floor(year / 10);

/** Rows of numbers that grow by doubling. */
class Rows<T extends Float64Array | Int32Array> {
  data: T;
  count = 0;
  constructor(readonly width: number, private readonly make: (n: number) => T) {
    this.data = make(width * 256);
  }
  add(values: ArrayLike<number>): number {
    if ((this.count + 1) * this.width > this.data.length) {
      const bigger = this.make(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data.set(values, this.count * this.width);
    return this.count++;
  }
  get bytes(): number {
    return this.count * this.width * this.data.BYTES_PER_ELEMENT;
  }
}

/** Row of a track that holds the newest row at or before a decade, or -1. */
function lastAtOrBefore(rows: number[], data: ArrayLike<number>, width: number, decade: number): number {
  let lo = 0;
  let hi = rows.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (data[rows[mid]! * width]! <= decade) {
      found = rows[mid]!;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

const CIV_W = 20;
const SET_W = 13;

export interface Recorded {
  decade: number;
  year: number;
  lands: Lands;
  civs: Map<number, Civ>;
  standing: Map<number, Settlement>;
}

export class Recorder {
  readonly #years: number[] = [];
  readonly #decades: number[] = [];
  readonly #frames: Uint16Array[] = [];
  #regions = 0;
  #last: Uint16Array | null = null;
  readonly #civRows = new Rows(CIV_W, (n) => new Float64Array(n));
  readonly #setRows = new Rows(SET_W, (n) => new Int32Array(n));
  readonly #civTracks = new Map<number, number[]>();
  readonly #setTracks = new Map<number, number[]>();
  readonly #strings: string[] = [""];
  readonly #stringIds = new Map<string, number>([["", 0]]);
  #cache: { index: number; planes: Uint16Array } | null = null;

  get count(): number {
    return this.#years.length;
  }
  get firstYear(): number | null {
    return this.#years[0] ?? null;
  }
  get lastYear(): number | null {
    return this.#years[this.#years.length - 1] ?? null;
  }
  /** Decade number of the newest snapshot, or null. */
  get lastDecade(): number | null {
    return this.#decades[this.#decades.length - 1] ?? null;
  }
  get firstDecade(): number | null {
    return this.#decades[0] ?? null;
  }

  /** Bytes held, counting the typed arrays and about 40 bytes per interned string and track entry. */
  get bytes(): number {
    let total = this.#civRows.bytes + this.#setRows.bytes;
    for (const frame of this.#frames) total += frame.byteLength;
    total += this.#years.length * 16 + this.#strings.length * 60;
    for (const track of this.#civTracks.values()) total += track.length * 8 + 40;
    for (const track of this.#setTracks.values()) total += track.length * 8 + 40;
    return total;
  }

  #text(value: string): number {
    let id = this.#stringIds.get(value);
    if (id === undefined) {
      id = this.#strings.length;
      this.#strings.push(value);
      this.#stringIds.set(value, id);
    }
    return id;
  }

  /**
   * Keeps one snapshot for the decade of `year`, if it is a newer decade than the last one.
   * `civs` and `settlements` are the records that changed since the last snapshot (the first call needs all of them).
   * Copies everything it needs; the lands arrays stay the caller's.
   */
  record(year: number, lands: Lands, civs: Iterable<Civ>, settlements: Iterable<Settlement>): boolean {
    const decade = decadeOf(year);
    const last = this.lastDecade;
    if (last !== null && decade <= last) return false;
    const n = lands.owner.length;
    if (this.#last === null || n !== this.#regions) {
      this.#regions = n;
      this.#last = null;
    }
    const now = new Uint16Array(PLANES * n);
    now.set(lands.owner, 0);
    now.set(lands.faith, n);
    now.set(lands.folk, 2 * n);
    now.set(lands.state, 3 * n);
    now.set(lands.development, 4 * n);
    for (let i = 0; i < n; i++) now[5 * n + i] = packPopulation(lands.population[i]!);
    const seq = this.#years.length;
    if (seq % KEY === 0 || this.#last === null) {
      this.#frames.push(now.slice());
    } else {
      this.#frames.push(diff(this.#last, now, n));
    }
    this.#last = now;
    this.#years.push(year);
    this.#decades.push(decade);
    for (const civ of civs) this.#addCiv(decade, civ);
    for (const settlement of settlements) this.#addSettlement(decade, settlement);
    return true;
  }

  #addCiv(decade: number, c: Civ): void {
    const row = [
      decade, c.id, this.#text(c.name), c.stage, c.age, c.color, c.emblem, c.capital, c.population, c.foundedYear,
      c.endedYear ?? Infinity, c.government, c.flag, c.ruler, c.faith, c.folk, c.path, c.overlord, c.wealth, c.golden ? 1 : 0,
    ];
    let track = this.#civTracks.get(c.id);
    if (!track) this.#civTracks.set(c.id, (track = []));
    const before = track[track.length - 1];
    if (before !== undefined && same(this.#civRows.data, before * CIV_W, row)) return;
    const at = this.#civRows.add(row);
    if (before !== undefined && this.#civRows.data[before * CIV_W] === decade) track[track.length - 1] = at;
    else track.push(at);
  }

  #addSettlement(decade: number, s: Settlement): void {
    const row = [
      decade, s.id, this.#text(s.name), s.civ, s.region, s.x, s.y, s.size, s.population, s.foundedYear,
      s.endedYear ?? NO_END, this.#text(s.formerNames.join("\u0001")), 0,
    ];
    let track = this.#setTracks.get(s.id);
    if (!track) this.#setTracks.set(s.id, (track = []));
    const before = track[track.length - 1];
    if (before !== undefined && same(this.#setRows.data, before * SET_W, row)) return;
    const at = this.#setRows.add(row);
    if (before !== undefined && this.#setRows.data[before * SET_W] === decade) track[track.length - 1] = at;
    else track.push(at);
  }

  /** Index of the newest snapshot at or before the decade of `year`, or -1 when none is that old. */
  indexFor(year: number): number {
    const decade = decadeOf(year);
    let lo = 0;
    let hi = this.#decades.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.#decades[mid]! <= decade) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found;
  }

  /** The recorded year of the snapshot that shows `year`, or null before the first one. */
  yearFor(year: number): number | null {
    const index = this.indexFor(year);
    return index < 0 ? null : this.#years[index]!;
  }

  /** What the world looked like in the decade of `year`. Fresh arrays and maps the caller may keep. */
  at(year: number): Recorded | null {
    const index = this.indexFor(year);
    if (index < 0) return null;
    const decade = this.#decades[index]!;
    const n = this.#regions;
    const planes = this.#planes(index);
    const lands: Lands = {
      owner: planes.slice(0, n),
      faith: planes.slice(n, 2 * n),
      folk: planes.slice(2 * n, 3 * n),
      state: new Uint8Array(n),
      development: new Uint8Array(n),
      population: new Uint32Array(n),
    };
    for (let i = 0; i < n; i++) {
      lands.state[i] = planes[3 * n + i]!;
      lands.development[i] = planes[4 * n + i]!;
      lands.population[i] = unpackPopulation(planes[5 * n + i]!);
    }
    const civs = new Map<number, Civ>();
    const cd = this.#civRows.data;
    for (const [id, track] of this.#civTracks) {
      const row = lastAtOrBefore(track, cd, CIV_W, decade);
      if (row < 0) continue;
      const o = row * CIV_W;
      civs.set(id, {
        id, name: this.#strings[cd[o + 2]!]!, stage: cd[o + 3]!, age: cd[o + 4]!, color: cd[o + 5]!, emblem: cd[o + 6]!,
        capital: cd[o + 7]!, population: cd[o + 8]!, foundedYear: cd[o + 9]!, endedYear: cd[o + 10] === Infinity ? null : cd[o + 10]!,
        government: cd[o + 11]!, flag: cd[o + 12]!, ruler: cd[o + 13]!, faith: cd[o + 14]!, folk: cd[o + 15]!, path: cd[o + 16]!,
        overlord: cd[o + 17]!, wealth: cd[o + 18]!, golden: cd[o + 19] === 1,
      });
    }
    const standing = new Map<number, Settlement>();
    const sd = this.#setRows.data;
    for (const [id, track] of this.#setTracks) {
      const row = lastAtOrBefore(track, sd, SET_W, decade);
      if (row < 0) continue;
      const o = row * SET_W;
      if (sd[o + 10] !== NO_END) continue;
      const former = this.#strings[sd[o + 11]!]!;
      standing.set(id, {
        id, name: this.#strings[sd[o + 2]!]!, civ: sd[o + 3]!, region: sd[o + 4]!, x: sd[o + 5]!, y: sd[o + 6]!, size: sd[o + 7]!,
        population: sd[o + 8]!, foundedYear: sd[o + 9]!, endedYear: null, formerNames: former ? former.split("\u0001") : [],
      });
    }
    return { decade, year: this.#years[index]!, lands, civs, standing };
  }

  /** Builds the six planes of one snapshot, walking forward from the nearest full copy. Do not keep the result. */
  #planes(index: number): Uint16Array {
    const n = this.#regions;
    const start = index - (index % KEY);
    let from = start;
    let planes: Uint16Array;
    const cache = this.#cache;
    if (cache && cache.index <= index && cache.index >= start) {
      planes = cache.planes;
      from = cache.index;
    } else {
      planes = this.#frames[start]!.slice();
    }
    for (let i = from + 1; i <= index; i++) apply(planes, this.#frames[i]!, n);
    this.#cache = { index, planes };
    return planes;
  }
}

function same(data: Float64Array | Int32Array, offset: number, row: number[]): boolean {
  for (let i = 1; i < row.length; i++) if (data[offset + i] !== row[i] && !(Number.isNaN(row[i]) && Number.isNaN(data[offset + i]))) return false;
  return true;
}

/** Layout per plane: count, then that many indexes, then that many values. */
function diff(before: Uint16Array, after: Uint16Array, n: number): Uint16Array {
  let changed = 0;
  for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) changed++;
  const out = new Uint16Array(PLANES + changed * 2);
  let at = 0;
  for (let p = 0; p < PLANES; p++) {
    const countAt = at++;
    let count = 0;
    for (let i = 0; i < n; i++) if (before[p * n + i] !== after[p * n + i]) out[at + count++] = i;
    for (let k = 0; k < count; k++) out[at + count + k] = after[p * n + out[at + k]!]!;
    out[countAt] = count;
    at += count * 2;
  }
  return out;
}

function apply(planes: Uint16Array, delta: Uint16Array, n: number): void {
  let at = 0;
  for (let p = 0; p < PLANES; p++) {
    const count = delta[at++]!;
    for (let k = 0; k < count; k++) planes[p * n + delta[at + k]!] = delta[at + count + k]!;
    at += count * 2;
  }
}
