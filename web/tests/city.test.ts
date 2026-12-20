import { describe, expect, it, test } from "vitest";
import { kindGrid } from "../src/features/city-buildings";
import { paintTown } from "../src/features/city-paint";
import { BUILDINGS, H, planTown, W, wetIn, type PlanInput } from "../src/features/city-plan";
import type { HistoryEvent } from "../src/contract";
import { abandonedText, builtThisCentury, builtYearText, disastersAt, foundedText, formerNamesText, holdings, yearsText } from "../src/features/city-text";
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
          // Only the ground counts: a roof may hide the street behind it.
          const ground = thing.kind === "field" || thing.kind === "tree" ? thing.h : 6;
          const rect = [thing.x + 1, thing.y + thing.h - ground, thing.w - 2, ground] as const;
          expect(wetIn(plan.water, ...rect), `${thing.kind} in water`).toBe(false);
          expect(wetIn(plan.road, ...rect), `${thing.kind} on a street`).toBe(false);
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
        expect(small.road.every((code, cell) => !code || large.road[cell]! > 0)).toBe(true);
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
        expect(planTown(input).road.some((code) => code > 0)).toBe(true);
        const picture = paintTown(input, colors, look);
        expect(picture.pixels.length).toBe(W * H * 4);
        expect(picture.pixels.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
      }
    }
    expect(paintTown(base(), colors, { ...look, ruined: true }).pixels).not.toEqual(paintTown(base(), colors, look).pixels);
  }, 30_000);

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

test("a town lists what went up in its region this century, and what is being built", () => {
  const site = (kind: number, name: string, region: number, builtYear: number, endedYear: number | null = null) => ({ kind, name, region, builtYear, endedYear });
  const sites = [
    site(1, "Sun Gate", 4, 1250),
    site(3, "Old Wall", 4, 1100),
    site(2, "Moon House", 4, 1290),
    site(5, "Far Dam", 7, 1280),
    site(0, "Ruin of Ka", 4, 1260),
    site(9, "Fallen Pillar", 4, 1270, 1295),
  ];
  const projects = [{ kind: 4, name: "Long Canal", region: 4, finishYear: 1310 }];
  const built = builtThisCentury(sites, projects, 4, 1300);
  expect(built.map((thing) => thing.name)).toEqual(["Long Canal", "Moon House", "Sun Gate"]);
  expect(builtYearText(built[0]!)).toBe("due by 1,310 CE");
  expect(builtYearText(built[1]!)).toBe("finished 1,290 CE");
  expect(built[2]!.word).toBe("wonder");
});

test("a town lists the disasters of its region, newest first", () => {
  const event = (id: number, type: number, region: number) => ({ id, type, region, year: id }) as HistoryEvent;
  const events = [event(1, 6, 4), event(2, 0, 4), event(3, 6, 5), event(4, 6, 4), event(5, 6, 4)];
  expect(disastersAt(events, 4).map((e) => e.id)).toEqual([5, 4, 1]);
  expect(disastersAt(events, 4, 2).map((e) => e.id)).toEqual([5, 4]);
});
