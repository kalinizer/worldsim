import { describe, expect, it } from "vitest";
import { founderText, foundingLegend } from "../src/features/city-text";

describe("founding legends (0233)", () => {
  it("is stable per town and names it", () => {
    const a = foundingLegend({ id: 7, name: "Ash" }, "Varrow", "Oru");
    expect(foundingLegend({ id: 7, name: "Ash" }, "Varrow", "Oru")).toBe(a);
    expect(a).toContain("Ash");
    expect(a).not.toMatch(/[{}]/);
    const many = new Set(Array.from({ length: 40 }, (_, id) => foundingLegend({ id, name: "X" }, null, null)));
    expect(many.size).toBeGreaterThan(4);
    for (const line of many) expect(line).not.toMatch(/[{}]/);
  });
  it("names the founding realm when known", () => {
    expect(founderText(-340, "Varrow")).toMatch(/^By \*Varrow\*, \d+ BCE$/);
    expect(founderText(12, null)).not.toMatch(/By/);
  });
});

describe("works in progress (0218)", () => {
  it("measures how far along a work is", async () => {
    const { workDone, builtThisCentury } = await import("../src/features/city-text");
    expect(workDone(100, 120, 110)).toBe(0.5);
    expect(workDone(100, 120, 90)).toBe(0);
    expect(workDone(100, 120, 130)).toBe(1);
    expect(workDone(100, 100, 100)).toBe(1);
    const things = builtThisCentury([], [{ kind: 1, name: "The Great Ziggurat", region: 3, startYear: 100, finishYear: 140 }], 3, 130);
    expect(things[0]!.progress).toBe(0.75);
  });
});
