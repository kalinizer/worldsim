import { expect, test } from "vitest";
import { DEFAULT_SEED, readSeed } from "../src/seed";
import { splitYear } from "../src/year";
import { regionLine } from "../src/ui/tooltip";
import { formatPeople } from "../src/ui/text";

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

test("land under the pointer reads as owner, people, folk and faith", () => {
  const lands = {
    owner: Uint16Array.from([0, 1, 0]),
    population: Uint32Array.from([0, 12400, 0]),
    folk: Uint16Array.from([0, 3, 0]),
    faith: Uint16Array.from([0, 5, 0]),
  };
  const store = {
    civs: new Map([[1, { name: "Kesh" }]]),
    folks: new Map([[3, { name: "Ura" }]]),
    faiths: new Map([[5, { name: "the Sun Path" }]]),
  } as unknown as Parameters<typeof regionLine>[2];
  expect(regionLine(1, lands, store)).toBe(`Kesh · ${formatPeople(12400)} people · Ura · the Sun Path`);
  expect(regionLine(2, lands, store)).toBeNull();
  expect(regionLine(0, lands, store)).toBeNull();
  // 0293: owned land says how built up it is.
  const built = { ...lands, development: Uint8Array.from([0, 100, 0]) };
  expect(regionLine(1, built, store)).toBe(`Kesh · ${formatPeople(12400)} people · Ura · the Sun Path · Farmed land`);
});
