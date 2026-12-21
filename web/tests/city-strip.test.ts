import { expect, test } from "vitest";
import { ownerStrip } from "../src/features/city-text";

test("owners as shares of the town's life, oldest first", () => {
  const strip = ownerStrip([{ civ: 1, from: 0, to: 300 }, { civ: 2, from: 300, to: null }], 400);
  expect(strip).toEqual([{ civ: 1, share: 0.75 }, { civ: 2, share: 0.25 }]);
  expect(ownerStrip([], 10)).toEqual([]);
});
