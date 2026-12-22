import { describe, expect, it } from "vitest";
import { PEOPLE_EVERY, PEOPLE_POINTS, RegionPeople } from "../src/features/region-logic";

describe("people of a region over time (0182)", () => {
  it("writes down due years once, in order", () => {
    const log = new RegionPeople();
    expect(log.record(-3000, Uint32Array.of(0, 10))).toBe(true);
    expect(log.record(-3000, Uint32Array.of(0, 99))).toBe(false);
    expect(log.record(-2999, Uint32Array.of(0, 99))).toBe(false);
    expect(log.record(-3000 + PEOPLE_EVERY, Uint32Array.of(0, 20))).toBe(true);
    expect(log.series(1)).toEqual({ years: [-3000, -2975], people: [10, 20] });
  });
  it("keeps a copy and spreads long runs over a fixed number of points", () => {
    const log = new RegionPeople();
    const row = Uint32Array.of(0, 1);
    log.record(0, row);
    row[1] = 500;
    expect(log.series(1).people).toEqual([1]);
    for (let i = 1; i < 200; i++) log.record(i * PEOPLE_EVERY, Uint32Array.of(0, i));
    const { years, people } = log.series(1);
    expect(people.length).toBeLessThanOrEqual(PEOPLE_POINTS);
    expect(years.at(-1)).toBe(199 * PEOPLE_EVERY);
    expect(people.at(-1)).toBe(199);
  });
});
