import { expect, test } from "vitest";
import type { Route } from "../src/contract";
import { bridgeCells, paintLines, type Cell } from "../src/features/routes-paths";

test("bridges stand where a land route crosses a river", () => {
  const path: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2]];
  const river = (x: number) => x === 2;
  expect(bridgeCells(path, river)).toEqual([{ at: [2, 2], flat: true }]);
  const down: Cell[] = [[5, 0], [5, 1], [5, 2]];
  expect(bridgeCells(down, (_x, y) => y === 1)).toEqual([{ at: [5, 1], flat: false }]);
});

test("a caravan bridge is painted in timber with rails on both sides, sea routes get none", () => {
  const route = (id: number, kind: number) => ({ id, kind, from: 1, to: 2, points: [], traffic: 1, openedYear: 0, closedYear: null }) as Route;
  const paths = new Map<number, Cell[]>([[1, [[0, 2], [1, 2], [2, 2], [3, 2]]], [2, [[0, 4], [1, 4], [2, 4]]]]);
  const pixels = paintLines([route(1, 0), route(2, 1)], paths, 6, 6, (x) => x === 2);
  const at = (x: number, y: number) => [...pixels.slice((y * 6 + x) * 4, (y * 6 + x) * 4 + 4)];
  expect(at(2, 2)).toEqual([0x89, 0x4a, 0x20, 255]);
  expect(at(2, 1)[3]).toBe(255);
  expect(at(2, 3)[3]).toBe(255);
  expect(at(2, 5)[3]).toBe(0);
});
