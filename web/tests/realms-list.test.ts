import { expect, test } from "vitest";
import type { Civ } from "../src/contract";
import { FIRST_SORT, listRealms, pressColumn } from "../src/features/realms-list-logic";

const civ = (id: number, name: string, population: number, over: Partial<Civ> = {}): Civ =>
  ({ id, name, stage: 2, age: 1, population, foundedYear: -1000 + id, endedYear: null, wealth: id * 10, ...over }) as Civ;

const civs = [civ(1, "Ura", 500), civ(2, "Kesh", 900), civ(3, "Bel", 700, { endedYear: 20 }), civ(4, "Tribe", 50, { stage: 0 })];

test("living realms come biggest first, without tribes or the fallen", () => {
  expect(listRealms(civs, FIRST_SORT, false).map((c) => c.name)).toEqual(["Kesh", "Ura"]);
  expect(listRealms(civs, FIRST_SORT, true).map((c) => c.name)).toEqual(["Kesh", "Bel", "Ura"]);
});

test("columns sort and turn round when pressed again", () => {
  const byName = pressColumn(FIRST_SORT, "name");
  expect(byName).toEqual({ key: "name", down: false });
  expect(listRealms(civs, byName, true).map((c) => c.name)).toEqual(["Bel", "Kesh", "Ura"]);
  const back = pressColumn(byName, "name");
  expect(listRealms(civs, back, true).map((c) => c.name)).toEqual(["Ura", "Kesh", "Bel"]);
  expect(pressColumn(FIRST_SORT, "people")).toEqual({ key: "people", down: false });
  expect(listRealms(civs, { key: "founded", down: false }, false).map((c) => c.name)).toEqual(["Ura", "Kesh"]);
});
