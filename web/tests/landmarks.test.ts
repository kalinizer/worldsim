import { describe, expect, it } from "vitest";
import { paintSprite } from "../src/sprites/paint";
import { MOST_LANDMARKS, STONE, landmarks } from "../src/features/landmarks-logic";

const e = (id: number, year: number, region: number, importance: number, epoch = false) => ({ id, year, region, importance, epoch });

describe("standing stones for turning points (0851)", () => {
  it("keeps epochs first, then the greatest events, one per region, up to the year", () => {
    const events = [e(1, 10, 5, 96), e(2, 20, 6, 80, true), e(3, 30, 5, 99), e(4, 40, 7, 50), e(5, 500, 8, 99)];
    expect(landmarks(events, 100)).toEqual([{ id: 2, region: 6 }, { id: 3, region: 5 }]);
    const many = Array.from({ length: 40 }, (_, i) => e(i + 1, 1, i + 1, 97));
    expect(landmarks(many, 10).length).toBe(MOST_LANDMARKS);
    expect(() => paintSprite(STONE, "#000000", "#000000")).not.toThrow();
  });
});
