import { describe, expect, it } from "vitest";
import { straitsOf, worksBeingBuilt } from "../src/features/sites-logic";


describe("works being built (0025)", () => {
  const project = (name: string, start: number, finish: number) => ({ kind: 1, civ: 1, region: 3, name, startYear: start, finishYear: finish, x: 0, y: 0 });

  it("lists soonest first with progress and marks what is due this decade", () => {
    const lines = worksBeingBuilt([project("Wall", 1000, 1040), project("Canal", 1000, 1012), project("Old", 900, 990)], 1010);
    expect(lines.map((l) => l.name)).toEqual(["Canal", "Wall"]);
    expect(lines[0]!.done).toBeCloseTo(10 / 12);
    expect(lines[0]!.soon).toBe(true);
    expect(lines[1]!.done).toBeCloseTo(0.25);
    expect(lines[1]!.soon).toBe(false);
  });

  it("a work started and due in the same year counts as done", () => {
    expect(worksBeingBuilt([project("Shrine", 50, 50)], 50)[0]!.done).toBe(1);
  });
});

describe("straits as choke points (0302)", () => {
  it("lists straits with the region they are named for", () => {
    const labels = [
      { text: "Strait of Ura", kind: "sea" as const, x: 10, y: 4, angle: 0 },
      { text: "Bay of Ura", kind: "sea" as const, x: 2, y: 2, angle: 0 },
      { text: "Strait of Kel", kind: "sea" as const, x: 5, y: 9, angle: 0 },
    ];
    const regions = [{ id: 7, name: "Ura", x: 0, y: 0, fertility: 1 }];
    expect(straitsOf(labels, regions)).toEqual([
      { name: "Strait of Kel", x: 5, y: 9, region: 0 },
      { name: "Strait of Ura", x: 10, y: 4, region: 7 },
    ]);
  });
});
