import { expect, test } from "vitest";
import type { Battle } from "../src/contract";
import { decisiveBattles, SWORDS, WAR_GAP } from "../src/features/battlefields-logic";
import { paintSprite } from "../src/sprites/paint";

const battle = (id: number, year: number, winner: number, loser: number, fallen: number, name = `Battle ${id}`): Battle =>
  ({ id, year, region: 1, winner, loser, name, fallen, event: 0 });

test("each war keeps its bloodiest named fight, and a long pause starts a new war", () => {
  const list = [
    battle(1, 100, 1, 2, 500),
    battle(2, 105, 2, 1, 900),
    battle(3, 110, 1, 2, 900),
    battle(4, 110 + WAR_GAP, 1, 2, 50),
    battle(5, 120, 3, 4, 10, ""),
    battle(6, 121, 3, 4, 20),
  ];
  expect(decisiveBattles(list).map((b) => b.id)).toEqual([2, 6, 4]);
  expect(decisiveBattles([])).toEqual([]);
});

test("the swords paint with the palette only", () => {
  expect(() => paintSprite(SWORDS, "#B8453A", "#813029")).not.toThrow();
  expect(new Set(SWORDS.map((row) => row.length))).toEqual(new Set([7]));
});
