import { describe, expect, it } from "vitest";
import { SLOW_FACTOR, battleSlowdown } from "../src/features/battle-slowmo-logic";

describe("slow motion for battles in view (0017)", () => {
  it("slows a battle near the middle of a close view only", () => {
    expect(battleSlowdown(8, { x: 500, y: 400 }, 1000, 800)).toBe(SLOW_FACTOR);
    expect(battleSlowdown(2, { x: 500, y: 400 }, 1000, 800)).toBe(1);
    expect(battleSlowdown(8, { x: 50, y: 400 }, 1000, 800)).toBe(1);
    expect(battleSlowdown(8, { x: 500, y: 790 }, 1000, 800)).toBe(1);
    expect(battleSlowdown(8, { x: 0, y: 0 }, 0, 0)).toBe(1);
  });
});
