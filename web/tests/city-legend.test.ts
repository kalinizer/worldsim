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
