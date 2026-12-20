import { expect, test } from "vitest";
import { topThree } from "../src/ui/civ-mix";

test("a realm's three biggest peoples, by the people in the land it holds", () => {
  const lands = {
    owner: Uint16Array.from([0, 1, 1, 1, 1, 1, 2]),
    population: Uint32Array.from([0, 500, 300, 150, 40, 10, 9999]),
    folk: Uint16Array.from([0, 7, 8, 9, 10, 0, 7]),
    faith: Uint16Array.from([0, 3, 3, 3, 3, 3, 4]),
    state: new Uint8Array(7),
    development: new Uint8Array(7),
  };
  expect(topThree(lands, 1, "folk")).toEqual([{ id: 7, share: 50 }, { id: 8, share: 30 }, { id: 9, share: 15 }]);
  expect(topThree(lands, 1, "faith")).toEqual([{ id: 3, share: 100 }]);
  expect(topThree(lands, 3, "folk")).toEqual([]);
});
