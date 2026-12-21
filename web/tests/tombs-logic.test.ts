import { expect, test } from "vitest";
import type { Person } from "../src/contract";
import { deservesTomb, TOMB, tombsAt } from "../src/features/tombs-logic";
import { paintSprite } from "../src/sprites/paint";

const person = (id: number, kind: number, note: string, diedYear: number | null, region = 4): Person =>
  ({ id, name: `P${id}`, house: "", kind, civ: 1, region, parent: 0, spouse: 0, note, bornYear: 0, diedYear }) as Person;

test("conquerors, prophets and rulers with a byname get tombs once dead", () => {
  expect(deservesTomb(person(1, 1, "", 100))).toBe(true);
  expect(deservesTomb(person(2, 0, "called the Great", 100))).toBe(true);
  expect(deservesTomb(person(3, 0, "called the Boy", 100))).toBe(false);
  expect(deservesTomb(person(4, 0, "", 100))).toBe(false);
  expect(deservesTomb(person(5, 2, "", null))).toBe(false);
  expect(deservesTomb(person(6, 1, "", 100, 0))).toBe(false);
});

test("tombs stand from the year of death, newest first", () => {
  const list = [person(1, 1, "", 100), person(2, 2, "", 300), person(3, 1, "", 200)];
  expect(tombsAt(list, 250).map((p) => p.id)).toEqual([3, 1]);
  expect(() => paintSprite(TOMB, "#ff0000", "#880000")).not.toThrow();
});
