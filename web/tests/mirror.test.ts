import { describe, expect, it } from "vitest";
import { mirrorSearch } from "../src/ui/world-badge";

describe("mirror world (1113)", () => {
  it("keeps the map seed and settings and swaps the history seed", () => {
    expect(mirrorSearch(42, { land: 0.4, history: 7 }, 99)).toBe("?seed=42&land=0.4&history=99");
    expect(mirrorSearch(42, {}, 5)).toBe("?seed=42&history=5");
  });
});
