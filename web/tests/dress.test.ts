import { describe, expect, it } from "vitest";
import { dressColor } from "../src/map/deep/life";

describe("clothes by culture (0438)", () => {
  it("gives one people one color before the industrial ages and the realm's after", () => {
    expect(dressColor("norse", 3, 0)).toBe(dressColor("norse", 7, 0));
    expect(dressColor("norse", 3, 1)).toBe(3);
    expect(dressColor("", 5, 0)).toBe(5);
    const colors = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map((f) => dressColor(f, 0, 0)));
    expect(colors.size).toBeGreaterThan(2);
    for (const c of colors) expect(c >= 0 && c < 12).toBe(true);
  });
});
