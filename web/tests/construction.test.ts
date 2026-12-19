import { expect, test } from "vitest";
import { BUILDING_STAGES, stageOf } from "../src/sprites/building-stages";
import { paintSprite } from "../src/sprites/paint";

test("a building site goes through four steps between its start and finish (0267)", () => {
  expect(stageOf(100, 130, 100)).toBe("foundation");
  expect(stageOf(100, 130, 110)).toBe("frame");
  expect(stageOf(100, 130, 121)).toBe("roof");
  expect(stageOf(100, 130, 130)).toBe("done");
  expect(stageOf(100, 100, 100)).toBe("done");
});

test("every stage is a 12 x 12 grid in palette colors", () => {
  for (const grid of Object.values(BUILDING_STAGES)) {
    expect(grid).toHaveLength(12);
    for (const row of grid) expect(row).toHaveLength(12);
    expect(() => paintSprite(grid, "#8E8476", "#635C53")).not.toThrow();
  }
});
