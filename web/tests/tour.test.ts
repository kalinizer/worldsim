import { describe, expect, it } from "vitest";
import { DEFAULT_DIRECTOR, loadDirector, newCentury, TOUR_STOPS, tourStops } from "../src/features/director-logic";

describe("century tour (0924)", () => {
  it("notices only the year a century turns", () => {
    expect(newCentury(99, 100)).toBe(true);
    expect(newCentury(100, 101)).toBe(false);
    expect(newCentury(150, 260)).toBe(true);
    expect(newCentury(200, 200)).toBe(false);
  });
  it("visits the biggest realms' capitals, each region once", () => {
    const where = new Map([[1, 10], [2, 10], [3, 30], [4, 40], [5, 50]]);
    const stops = tourStops([{ capital: 1 }, { capital: 2 }, { capital: 9 }, { capital: 3 }, { capital: 4 }, { capital: 5 }], (id) => where.get(id));
    expect(stops).toEqual([10, 30, 40]);
    expect(stops.length).toBe(TOUR_STOPS);
  });
  it("is off unless the watcher turns it on, and is remembered", () => {
    expect(DEFAULT_DIRECTOR.tour).toBe(false);
    expect(loadDirector({ getItem: () => JSON.stringify({ tour: true }) }).tour).toBe(true);
  });
});
