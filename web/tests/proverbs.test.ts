import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PROVERB_CULTURES, cultureRow, proverbAt, proverbCount, proverbOf, proverbsOf } from "../src/features/proverbs";

const SOURCE = readFileSync(new URL("../src/features/proverbs.ts", import.meta.url), "utf8");

describe("proverbs by culture", () => {
  it("gives every culture a full set of clean, different lines", () => {
    expect(PROVERB_CULTURES).toBe(18);
    for (let culture = 0; culture < PROVERB_CULTURES; culture++) {
      const list = proverbsOf(culture);
      expect(proverbCount(culture)).toBeGreaterThanOrEqual(8);
      expect(list).toHaveLength(proverbCount(culture));
      expect(new Set(list).size).toBe(list.length);
      for (const text of list) {
        expect(text).toMatch(/^[A-Z].*\.$/);
        expect(text).not.toMatch(/[{}]/);
        expect(text).not.toMatch(/\s{2}/);
        expect(text).not.toContain("the the");
      }
    }
  });

  it("keeps cultures apart", () => {
    const sets = Array.from({ length: PROVERB_CULTURES }, (_, culture) => new Set(proverbsOf(culture)));
    for (let a = 0; a < sets.length; a++) {
      for (let b = a + 1; b < sets.length; b++) {
        const shared = [...sets[a]!].filter((line) => sets[b]!.has(line));
        expect(shared).toEqual([]);
      }
    }
  });

  it("is stable for a culture and seed", () => {
    for (let culture = 0; culture < PROVERB_CULTURES; culture++) {
      for (const seed of [0, 1, 7, 42, -9, 65535]) {
        expect(proverbOf(culture, seed)).toBe(proverbOf(culture, seed));
        expect(proverbsOf(culture)).toContain(proverbOf(culture, seed));
      }
    }
  });

  it("reaches more than one template as the seed changes", () => {
    for (let culture = 0; culture < PROVERB_CULTURES; culture++) {
      const picked = new Set(Array.from({ length: 64 }, (_, seed) => proverbOf(culture, seed)));
      expect(picked.size).toBeGreaterThan(1);
    }
  });

  it("wraps and clamps odd inputs", () => {
    expect(cultureRow(PROVERB_CULTURES)).toBe(0);
    expect(cultureRow(-1)).toBe(PROVERB_CULTURES - 1);
    expect(cultureRow(Number.NaN)).toBe(0);
    expect(proverbAt(PROVERB_CULTURES, 0)).toBe(proverbAt(0, 0));
    expect(proverbAt(-1, 0)).toBe(proverbAt(PROVERB_CULTURES - 1, 0));
    expect(proverbAt(0, -1)).toBe(proverbAt(0, proverbCount(0) - 1));
    expect(proverbAt(0, proverbCount(0))).toBe(proverbAt(0, 0));
    expect(proverbOf(Number.NaN, Number.NaN)).toBe(proverbOf(0, 0));
    expect(proverbsOf(0, 0)).toEqual([]);
    expect(proverbsOf(0, 2)).toEqual(proverbsOf(0).slice(0, 2));
    expect(proverbsOf(0, 999)).toHaveLength(proverbCount(0));
    expect(proverbsOf(0, -3)).toEqual([]);
  });

  it("uses no clock, dice or outside modules", () => {
    expect(SOURCE).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
    expect(SOURCE).not.toMatch(/\bimport\b|\brequire\b/);
  });
});
