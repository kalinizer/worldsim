import { describe, expect, it } from "vitest";
import { paintSprite } from "../src/sprites/paint";
import { armsGrid } from "../src/ui/coat-of-arms";

describe("coats of arms (0432)", () => {
  it("is 16x16, stable per house, paintable, and varies between houses", () => {
    const a = armsGrid("Varrow");
    expect(a.length).toBe(16);
    for (const row of a) expect(row.length).toBe(16);
    expect(armsGrid("Varrow")).toEqual(a);
    expect(() => paintSprite(a, "#000000", "#111111")).not.toThrow();
    const many = new Set(["Ash", "Oru", "Tel", "Kar", "Mira", "Senn", "Dol", "Vee"].map((h) => armsGrid(h).join("")));
    expect(many.size).toBeGreaterThan(5);
  });
});
