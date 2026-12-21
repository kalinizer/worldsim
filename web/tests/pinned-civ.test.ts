import { describe, expect, it } from "vitest";
import { pinnedLines } from "../src/ui/pinned-civ";

describe("pinned realm card (0965)", () => {
  it("names the realm and its few facts, and says when it is gone", () => {
    const civ = { name: "Ash", stage: 2, age: 1, population: 120_000, endedYear: null, golden: true };
    const lines = pinnedLines(civ, 500);
    expect(lines.title.startsWith("Ash, ")).toBe(true);
    expect(lines.facts).toContain("golden age");
    expect(pinnedLines({ ...civ, endedYear: 400 }, 500)).toEqual({ title: "Ash", facts: "Gone" });
  });
});
