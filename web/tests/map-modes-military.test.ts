import { expect, test } from "vitest";
import type { Army } from "../src/contract";
import { legendFor, MIGHT_COLORS, mightSteps, MODES } from "../src/features/map-modes-data";

const army = (id: number, civ: number, strength: number): Army => ({ id, civ, enemy: 99, region: 1, toward: 1, strength, kind: 0, general: 0, besieging: 0 });

test("military mode is listed", () => {
  expect(MODES).toContain("military");
  expect(MIGHT_COLORS).toHaveLength(5);
});

test("each realm's armies add up, against the one that fields the most", () => {
  const steps = mightSteps([army(1, 2, 0.6), army(2, 2, 0.4), army(3, 3, 0.5), army(4, 4, 0.01)]);
  expect(steps.get(2)).toBe(5);
  expect(steps.get(3)).toBe(3);
  expect(steps.get(4)).toBe(1);
  expect(mightSteps([]).size).toBe(0);
});

test("the legend says when nobody fights", () => {
  const sources = { lands: { owner: new Uint16Array(2) }, civs: new Map(), faiths: new Map(), folks: new Map(), year: 0, armies: [] } as never;
  expect(legendFor("military", sources).note).toBe("No armies are in the field.");
  const fighting = { ...(sources as object), armies: [army(1, 2, 1)] } as never;
  expect(legendFor("military", fighting).rows).toHaveLength(5);
});
