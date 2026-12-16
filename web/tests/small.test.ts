import { expect, test } from "vitest";
import { DEFAULT_SEED, readSeed } from "../src/seed";
import { splitYear } from "../src/year";

test.each([
  [-2999, "3,000", "BCE"],
  [-1, "2", "BCE"],
  [0, "1", "BCE"],
  [1, "1", "CE"],
  [1500, "1,500", "CE"],
])("year %i reads as %s %s", (year, number, era) => {
  expect(splitYear(year)).toEqual({ number, era });
});

test("the seed comes from the address", () => {
  expect(readSeed("?seed=9127")).toBe(9127);
  expect(readSeed("?seed=0")).toBe(0);
  expect(readSeed("?seed=4294967295")).toBe(4294967295);
});

test.each(["", "?seed=", "?seed=-1", "?seed=1.5", "?seed=abc", "?seed=4294967296"])("bad seed %j falls back", (search) => {
  expect(readSeed(search)).toBe(DEFAULT_SEED);
});
