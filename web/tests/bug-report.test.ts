import { describe, expect, it } from "vitest";
import { bugReport } from "../src/ui/bug-report";

describe("bug report (1165)", () => {
  it("holds the seeds, the year and a link to the same world", () => {
    const text = bugReport({ seed: 42, settings: { history: 7, land: 0.4 }, year: 812, origin: "https://example.test/sim", agent: "Test" });
    expect(text).toContain("Map seed: 42");
    expect(text).toContain("History seed: 7");
    expect(text).toContain("Year when reported: 812");
    expect(text).toContain("https://example.test/sim/?seed=42&land=0.4&history=7");
  });
});
