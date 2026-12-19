import { expect, test } from "vitest";
import type { Civ, Faith, Lands } from "../src/contract";
import {
  ancestryOf,
  branchesOf,
  childrenOf,
  faithDates,
  faithKind,
  followersByFaith,
  isFaithAlive,
  NO_FAITHS_YET,
  parentOf,
  realmsOfFaith,
  summarizeFaith,
} from "../src/features/faith";

const faith = (id: number, over: Partial<Faith> = {}): Faith => ({
  id, name: `Faith${id}`, kind: 1, parent: 0, culture: 0, color: 1, founder: 0, holyRegion: 1, creed: "", foundedYear: 0, endedYear: null, ...over,
});

const civ = (id: number, over: Partial<Civ> = {}): Civ => ({
  id, name: `Civ${id}`, stage: 2, age: 1, color: 1, emblem: 0, capital: 0, population: 1000, foundedYear: 0, endedYear: null,
  government: 0, flag: 0, ruler: 0, faith: 1, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false, ...over,
});

const lands = (faiths: number[], people: number[]): Lands => ({
  owner: new Uint16Array(faiths.length),
  population: Uint32Array.from(people),
  faith: Uint16Array.from(faiths),
  folk: new Uint16Array(faiths.length),
  state: new Uint8Array(faiths.length),
  development: new Uint8Array(faiths.length),
});

const byId = (...list: Faith[]): Map<number, Faith> => new Map(list.map((one) => [one.id, one]));

test("kinds, dates and life spans come straight from the record", () => {
  expect([0, 1, 2, 3, 9].map(faithKind)).toEqual(["Folk belief", "Religion", "Sect", "Ideology", "Folk belief"]);
  expect(faithDates(faith(1, { foundedYear: -1203 }))).toBe("1,204 BCE to now");
  expect(faithDates(faith(2, { foundedYear: 100, endedYear: 450 }))).toBe("100 CE to 450 CE");
  expect(isFaithAlive(faith(1, { foundedYear: 100 }), 99)).toBe(false);
  expect(isFaithAlive(faith(1, { foundedYear: 100 }), 100)).toBe(true);
  expect(isFaithAlive(faith(2, { foundedYear: 100, endedYear: 450 }), 449)).toBe(true);
  expect(isFaithAlive(faith(2, { foundedYear: 100, endedYear: 450 }), 450)).toBe(false);
  expect(NO_FAITHS_YET).toBe("No faith has taken hold yet.");
});

test("followers add up the people of every region that holds a faith", () => {
  const counts = followersByFaith(lands([0, 1, 1, 2, 0], [999, 100, 250, 75, 500]));
  expect(counts.get(1)).toBe(350);
  expect(counts.get(2)).toBe(75);
  expect(counts.has(0)).toBe(false);
  expect(followersByFaith(lands([1, 1], [10, 20])).get(1)).toBe(20);
});

test("main realms are living realms that hold the faith as their state faith", () => {
  const list = [
    civ(1, { faith: 2, population: 300 }),
    civ(2, { faith: 2, population: 900, foundedYear: 200 }),
    civ(3, { faith: 2, population: 500, endedYear: 400 }),
    civ(4, { faith: 2, population: 700, foundedYear: 500 }),
    civ(5, { faith: 1, population: 800 }),
  ];
  expect(realmsOfFaith(2, list, 450).map((one) => one.id)).toEqual([2, 1]);
  expect(realmsOfFaith(2, list, 500).map((one) => one.id)).toEqual([2, 4, 1]);
  expect(realmsOfFaith(0, list, 450)).toEqual([]);
});

test("parents and branches follow links without looping on bad data", () => {
  const root = faith(1, { kind: 1, foundedYear: -500 });
  const sect = faith(2, { kind: 2, parent: 1, foundedYear: 100 });
  const reform = faith(3, { kind: 2, parent: 2, foundedYear: 220 });
  const cousin = faith(4, { kind: 2, parent: 1, foundedYear: 120 });
  const orphan = faith(5, { parent: 99 });
  const self = faith(6, { parent: 6 });
  const map = byId(root, sect, reform, cousin, orphan, self);

  expect(parentOf(map, sect)?.id).toBe(1);
  expect(parentOf(map, orphan)).toBeNull();
  expect(parentOf(map, self)).toBeNull();
  expect(ancestryOf(map, 3).map((one) => one.id)).toEqual([1, 2]);
  expect(ancestryOf(map, 1)).toEqual([]);
  expect(childrenOf(map, 1).map((one) => one.id)).toEqual([2, 4]);
  expect(childrenOf(map, 3)).toEqual([]);
  expect(branchesOf(map, 1).map((branch) => [branch.faith.id, branch.depth])).toEqual([[2, 1], [3, 2], [4, 1]]);
  expect(branchesOf(map, 3)).toEqual([]);

  const loop = byId(faith(10, { parent: 11 }), faith(11, { parent: 10 }));
  expect(ancestryOf(loop, 10).map((one) => one.id)).toEqual([11]);
  expect(branchesOf(loop, 10).map((branch) => branch.faith.id)).toEqual([11]);
});

test("a summary joins the faith with its tree, followers and realms", () => {
  const root = faith(1, { foundedYear: 0 });
  const sect = faith(2, { parent: 1, foundedYear: 150 });
  const map = byId(root, sect);
  const followers = new Map([[1, 1200], [2, 300]]);
  const out = summarizeFaith(root, map, [civ(1, { faith: 1 }), civ(2, { faith: 2 })], 300, followers);
  expect(out.parent).toBeNull();
  expect(out.branches.map((branch) => branch.faith.id)).toEqual([2]);
  expect(out.followers).toBe(1200);
  expect(out.realms.map((one) => one.id)).toEqual([1]);
  expect(out.living).toBe(true);
  const gone = summarizeFaith(faith(3, { foundedYear: 0, endedYear: 200 }), map, [], 300, followers);
  expect(gone.living).toBe(false);
  expect(gone.followers).toBe(0);
});
