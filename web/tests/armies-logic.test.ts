import { describe, expect, it } from "vitest";
import type { Army } from "../src/contract";
import { along, ARMY_GRIDS, armyLabel, DIGITS, DUST, markerPlace, SIEGE_RING, strengthDigit } from "../src/features/armies-logic";
import { paintSprite } from "../src/sprites/paint";

const army = (over: Partial<Army> = {}): Army => ({ id: 1, civ: 2, enemy: 3, region: 10, toward: 11, strength: 0.5, kind: 0, general: 0, besieging: 0, ...over });

describe("army sprites", () => {
  it("are 8 by 8 and paint with known colors", () => {
    for (const grid of [...ARMY_GRIDS, ...DUST]) {
      expect(grid).toHaveLength(8);
      for (const row of grid) expect(row).toHaveLength(8);
      expect(() => paintSprite(grid, "#ff0000", "#880000")).not.toThrow();
    }
    expect(ARMY_GRIDS).toHaveLength(6);
  });

  it("digits 1 to 9 are 3 by 5", () => {
    for (let d = 1; d <= 9; d++) {
      expect(DIGITS[d]).toHaveLength(5);
      for (const row of DIGITS[d]!) expect(row).toHaveLength(3);
    }
  });
});

describe("army places and badges", () => {
  const places = new Map([
    [10, { x: 0, y: 0 }],
    [11, { x: 10, y: 0 }],
  ]);
  const at = (r: number) => places.get(r);

  it("the strongest army reads 9, the weakest at least 1", () => {
    expect(strengthDigit(1)).toBe(9);
    expect(strengthDigit(0.01)).toBe(1);
    expect(strengthDigit(0.5)).toBe(5);
  });

  it("marches part of the way, and a besieger sits by the walls", () => {
    expect(markerPlace(army(), at)).toEqual({ x: 4, y: 0 });
    expect(markerPlace(army({ besieging: 4 }), at)).toEqual({ x: 7, y: 0 });
    expect(markerPlace(army({ toward: 10 }), at)).toEqual({ x: 0, y: 0 });
    expect(markerPlace(army({ region: 99 }), at)).toBeNull();
    expect(along({ x: 0, y: 0 }, { x: 2, y: 2 }, 2)).toEqual({ x: 2, y: 2 });
  });

  it("labels say who fights whom", () => {
    expect(armyLabel(army({ kind: 3, strength: 1 }), "Ura", "Kel")).toBe("Fleet of Ura against Kel, strength 9 of 9");
  });
});

describe("siege works (0247)", () => {
  it("are a 12 by 12 ring with an empty middle", () => {
    expect(SIEGE_RING).toHaveLength(12);
    for (const row of SIEGE_RING) expect(row).toHaveLength(12);
    expect(SIEGE_RING[5]!.slice(3, 9)).toBe("......");
    expect(() => paintSprite(SIEGE_RING, "#ff0000", "#880000")).not.toThrow();
  });
});
