import { describe, expect, it } from "vitest";
import { grainWord } from "../src/ui/civ-panel";

describe("price of grain in a word (0364)", () => {
  it("reads 100 as fair and climbs to hunger prices", () => {
    expect(grainWord(70)).toBe("Cheap");
    expect(grainWord(100)).toBe("Fair");
    expect(grainWord(130)).toBe("Rising");
    expect(grainWord(160)).toBe("Dear");
    expect(grainWord(240)).toBe("Hunger prices");
  });
});

describe("inflation line (0322)", () => {
  it("says nothing for honest money and warns after a debasement", async () => {
    const { inflationText } = await import("../src/ui/civ-panel");
    expect(inflationText(0)).toBeNull();
    expect(inflationText(undefined)).toBeNull();
    expect(inflationText(0.6)).toMatch(/debased lately/);
    expect(inflationText(0.2)).toMatch(/old debasement/);
  });
});

describe("politics lately (0558)", () => {
  it("lists a realm's own newest political events", async () => {
    const { politicsOf } = await import("../src/ui/civ-panel");
    const ev = (id: number, type: number, civs: number[]) => ({ id, year: id, type, civs, region: 0, major: false, epoch: false, text: `e${id}`, importance: 10 });
    const events = [ev(1, 9, [1]), ev(2, 9, [2, 1]), ev(3, 0, [1]), ev(4, 9, [1]), ev(5, 9, [1])];
    expect(politicsOf(events, 1, 2).map((e) => e.id)).toEqual([5, 4]);
    expect(politicsOf(events, 2, 5).map((e) => e.id)).toEqual([2]);
  });
});
