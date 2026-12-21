import { expect, test } from "vitest";
import type { Civ, HistoryEvent } from "../src/contract";
import { neverMet } from "../src/features/recap-logic";

const civ = (id: number, name: string, founded: number, ended: number | null) => ({ id, name, foundedYear: founded, endedYear: ended }) as Civ;
const event = (civs: number[]) => ({ civs }) as HistoryEvent;

test("the two biggest realms that lived together and never met", () => {
  const civs = new Map([
    [1, civ(1, "Ura", 0, null)],
    [2, civ(2, "Kel", 0, null)],
    [3, civ(3, "Om", 0, null)],
    [4, civ(4, "Old", -900, -700)],
  ]);
  const landAt = new Map([
    [1, { value: 40, year: 0 }],
    [2, { value: 30, year: 0 }],
    [3, { value: 20, year: 0 }],
    [4, { value: 50, year: -800 }],
  ]);
  const records = { civs, tracker: { landAt }, events: [event([1, 2])] } as never;
  // Old never lived beside the others; Ura met Kel; Ura and Om never met.
  expect(neverMet(records)).toEqual(["Ura", "Om"]);
  const all = { civs, tracker: { landAt }, events: [event([1, 2]), event([1, 3]), event([2, 3])] } as never;
  expect(neverMet(all)).toBeNull();
});
