import { describe, expect, it } from "vitest";
import { CUES, battleInView } from "../src/features/alerts-chime";
import { battleSlowdown } from "../src/features/battle-slowmo-logic";

describe("battle sounds near the camera (1017)", () => {
  it("sounds only for a battle close in view", () => {
    expect(battleInView([{ x: 500, y: 400 }], 8, 1000, 800, battleSlowdown)).toBe(true);
    expect(battleInView([{ x: 500, y: 400 }], 2, 1000, 800, battleSlowdown)).toBe(false);
    expect(battleInView([{ x: 20, y: 20 }], 8, 1000, 800, battleSlowdown)).toBe(false);
    expect(battleInView([], 8, 1000, 800, battleSlowdown)).toBe(false);
  });
  it("has short, quiet notes", () => {
    for (const n of CUES.clash) {
      expect(n.length).toBeLessThanOrEqual(0.5);
      expect(n.level).toBeLessThanOrEqual(0.1);
    }
  });
});
