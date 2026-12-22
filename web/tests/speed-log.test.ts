import { describe, expect, it } from "vitest";
import { logSpeed, readSaveFile, saveFileText, speedAt } from "../src/god-saves";

describe("speed changes kept in the save (0026)", () => {
  it("logs each change once, and a change in the same year replaces the last", () => {
    let log: [number, number][] = [];
    log = logSpeed(log, -3000, 1);
    log = logSpeed(log, -2900, 5);
    log = logSpeed(log, -2900, 10);
    log = logSpeed(log, -2800, 10);
    log = logSpeed(log, -2700, 0);
    expect(log).toEqual([[-3000, 1], [-2900, 10], [-2700, 0]]);
    expect(logSpeed([[1, 5], [2, 1]], 2, 5)).toEqual([[1, 5]]);
  });
  it("tells the speed in any year", () => {
    const log: [number, number][] = [[-3000, 1], [-2900, 10], [-2700, 0]];
    expect(speedAt(log, -3100)).toBeNull();
    expect(speedAt(log, -2950)).toBe(1);
    expect(speedAt(log, -2900)).toBe(10);
    expect(speedAt(log, 0)).toBe(0);
  });
  it("travels in a save file and drops broken entries", () => {
    const save = { seed: 7, year: 100, acts: [{ year: -2990, kind: 0, target: 0, choice: 0 }], world: "Seed 7", god: "Ora", speeds: [[-3000, 1], [-2000, 25]] as [number, number][] };
    expect(readSaveFile(saveFileText(save))?.speeds).toEqual(save.speeds);
    const text = JSON.parse(saveFileText(save)) as Record<string, unknown>;
    text.speeds = [[-3000, 1], ["x", 2], [-3500, 5], [-1000, -1], [-500, 100]];
    expect(readSaveFile(JSON.stringify(text))?.speeds).toEqual([[-3000, 1], [-500, 100]]);
  });
});
