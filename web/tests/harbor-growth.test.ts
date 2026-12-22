import { describe, expect, it } from "vitest";
import { piersFor, planTown, type Builders } from "../src/map/deep/towns";

const builders = (): Builders => ({ folk: ["round"], layout: 0, ruler: ["round"], faith: "", faithColor: 0, biome: 5 });

describe("harbors grow with trade (0228)", () => {
  it("adds piers as more sea routes call", () => {
    expect([0, 1, 2, 3, 4, 9].map(piersFor)).toEqual([1, 1, 2, 2, 3, 3]);
  });
  it("draws more piers for a busy port", () => {
    const dry = (x: number) => x < 53;
    const piers = (ships: number) => (planTown({ id: 7, x: 50, y: 50, size: 5, age: 3, group: 0, color: 3, capital: false, ships, ...builders() }, dry).things.get("pier")?.length ?? 0) / 8;
    expect(piers(0)).toBe(1);
    expect(piers(5)).toBeGreaterThan(piers(0));
  });
});
