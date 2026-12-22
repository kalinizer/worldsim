import { describe, expect, it } from "vitest";
import { autoSpeedStep, suggestedSpeed } from "../src/ui/auto-speed";

const civ = (age: number, endedYear: number | null = null) => ({ age, endedYear });

describe("speed that follows the age (0009)", () => {
  it("runs slow among the first tribes and faster once realms fill the map", () => {
    expect(suggestedSpeed([civ(0), civ(0)])).toBe(1);
    expect(suggestedSpeed(Array.from({ length: 12 }, () => civ(0)))).toBe(5);
    expect(suggestedSpeed([civ(1), civ(2)])).toBe(5);
    expect(suggestedSpeed([civ(4)])).toBe(25);
    expect(suggestedSpeed([civ(5, 100), civ(1)])).toBe(5);
  });
  it("sets the speed, follows it, and stands down when the watcher picks another", () => {
    expect(autoSpeedStep(false, 5, 25, null)).toEqual({ speed: null, last: null, off: false });
    expect(autoSpeedStep(true, 1, 5, null)).toEqual({ speed: 5, last: 5, off: false });
    expect(autoSpeedStep(true, 5, 5, 5)).toEqual({ speed: null, last: 5, off: false });
    expect(autoSpeedStep(true, 5, 25, 5)).toEqual({ speed: 25, last: 25, off: false });
    expect(autoSpeedStep(true, 0, 25, 5)).toEqual({ speed: null, last: 5, off: false });
    expect(autoSpeedStep(true, 100, 25, 25)).toEqual({ speed: null, last: null, off: true });
  });
});
