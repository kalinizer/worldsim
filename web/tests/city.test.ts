import { describe, expect, it } from "vitest";
import { kindGrid } from "../src/features/city-buildings";
import { paintTown } from "../src/features/city-paint";
import { BUILDINGS, H, overlaps, planTown, W, wetIn, type PlanInput } from "../src/features/city-plan";
import { abandonedText, foundedText, formerNamesText, holdings, yearsText } from "../src/features/city-text";
import { CIV_COLORS } from "../src/map/palette";

const base = (over: Partial<PlanInput> = {}): PlanInput => ({ id: 7, size: 3, age: 2, river: true, coast: true, biome: 4, ...over });
const colors = { civ: CIV_COLORS[1]![0], civDark: CIV_COLORS[1]![1], faith: CIV_COLORS[8]![0], faithDark: CIV_COLORS[8]![1] };
const look = { frame: 0, ruined: false, owners: 1, population: 900 };

describe("town plan", () => {
  it("is the same for the same input", () => {
    expect(planTown(base())).toEqual(planTown(base()));
    expect(planTown(base({ id: 8 })).things).not.toEqual(planTown(base()).things);
  });

  it("keeps buildings off streets and water", () => {
    for (let id = 1; id <= 12; id++) {
      for (let size = 0; size <= 7; size++) {
        const plan = planTown(base({ id, size, age: id % 8, river: id % 2 === 0, coast: id % 3 === 0 }));
        for (const thing of plan.things) {
          if (!BUILDINGS.has(thing.kind) && thing.kind !== "tree" && thing.kind !== "field") continue;
          expect(wetIn(plan.water, thing.x, thing.y, thing.w, thing.h), `${thing.kind} in water`).toBe(false);
          for (const street of plan.streets) expect(overlaps(thing, street), `${thing.kind} on ${street.key}`).toBe(false);
          expect(thing.x >= 0 && thing.y >= 0 && thing.x + thing.w <= W && thing.y + thing.h <= H).toBe(true);
        }
      }
    }
  });

  it("keeps every street of a smaller town in a larger one", () => {
    for (const id of [1, 2, 3, 9]) {
      for (let size = 0; size < 7; size++) {
        const small = planTown(base({ id, size }));
        const large = planTown(base({ id, size: size + 1 }));
        for (const street of small.streets) {
          const same = large.streets.find((s) => s.key === street.key);
          expect(same, `${street.key} at ${size}`).toBeDefined();
          expect(same!.x <= street.x && same!.y <= street.y && same!.x + same!.w >= street.x + street.w && same!.y + same!.h >= street.y + street.h).toBe(true);
        }
      }
    }
  });

  it("keeps the old buildings in place as the town grows", () => {
    const small = planTown(base({ size: 2, coast: false, river: false })).things.filter((t) => BUILDINGS.has(t.kind));
    const large = planTown(base({ size: 6, coast: false, river: false })).things.filter((t) => BUILDINGS.has(t.kind));
    for (const thing of small) expect(large.some((t) => t.x === thing.x && t.y === thing.y), thing.kind).toBe(true);
  });

  it("has more buildings in a larger town", () => {
    let before = -1;
    for (let size = 0; size <= 7; size++) {
      const count = planTown(base({ id: 5, size, river: false, coast: false })).things.filter((t) => BUILDINGS.has(t.kind)).length;
      expect(count).toBeGreaterThanOrEqual(before);
      before = count;
    }
    expect(before).toBeGreaterThan(planTown(base({ id: 5, size: 0, river: false, coast: false })).things.length / 2);
  });

  it("gives a plan and a picture for every size and age", () => {
    for (let size = 0; size <= 7; size++) {
      for (let age = 0; age <= 7; age++) {
        const input = base({ id: size * 8 + age, size, age, biome: 2 + ((size + age) % 8) });
        expect(planTown(input).streets.length).toBeGreaterThan(0);
        const picture = paintTown(input, colors, look);
        expect(picture.pixels.length).toBe(W * H * 4);
        expect(picture.pixels.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
      }
    }
    expect(paintTown(base(), colors, { ...look, ruined: true }).pixels).not.toEqual(paintTown(base(), colors, look).pixels);
  });

  it("draws the same picture twice, and moves the little pixels with the frame", () => {
    expect(paintTown(base(), colors, look).pixels).toEqual(paintTown(base(), colors, look).pixels);
    expect(paintTown(base(), colors, { ...look, frame: 5 }).pixels).not.toEqual(paintTown(base(), colors, look).pixels);
  });

  it("has a grid for every building", () => {
    for (const kind of [...BUILDINGS, "ship", "tree"] as const) {
      const grid = kindGrid(kind, 1, 3, 4);
      expect(grid.every((row) => row.length === grid[0]!.length)).toBe(true);
    }
  });
});

describe("town texts", () => {
  it("names the former names", () => {
    expect(formerNamesText([])).toBeNull();
    expect(formerNamesText(["Ur"])).toBe("once *Ur*");
    expect(formerNamesText(["Ur", "Uruk"])).toBe("once *Ur*, then *Uruk*");
  });

  it("lists one owner, many owners and the end", () => {
    const one = holdings({ owners: [{ civ: 1, sinceYear: -300 }] }, { foundedYear: -300, endedYear: null });
    expect(one).toEqual([{ civ: 1, from: -300, to: null }]);
    expect(yearsText(one[0]!)).toBe("301 BCE to now");
    const two = holdings({ owners: [{ civ: 1, sinceYear: -300 }, { civ: 2, sinceYear: 100 }] }, { foundedYear: -300, endedYear: 1204 });
    expect(two.map((h) => h.to)).toEqual([100, 1204]);
    expect(abandonedText({ endedYear: 1204 })).toBe("Abandoned in 1,204 CE");
    expect(abandonedText({ endedYear: null })).toBeNull();
    expect(foundedText({ foundedYear: 5, endedYear: null })).toBe("Founded in 5 CE");
  });
});
