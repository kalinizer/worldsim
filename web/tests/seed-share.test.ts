import { describe, expect, it, test } from "vitest";
import { freshHistorySeed, seedsText } from "../src/seed";
import { cleanSettings } from "../src/settings";
import { decodeSeedShare, encodeSeedShare, readSeedShare, seedShareLink, seedShareSearch } from "../src/features/seed-share";

describe("sharing a world", () => {
  it("packs a seed and settings into a short code that reads back the same", () => {
    expect(encodeSeedShare(42)).toBe("W16");
    expect(encodeSeedShare(0)).toBe("W0");
    expect(encodeSeedShare(0xffff_ffff)).toBe(`W${(0xffff_ffff).toString(36)}`);
    expect(decodeSeedShare(" W16\n")).toEqual({ seed: 42, settings: {} });

    const settings = { land: 0.25, continents: 5, temperature: 0.35, rain: -1, age: 0.9 };
    const code = encodeSeedShare(77, settings)!;
    expect(decodeSeedShare(code)).toEqual({ seed: 77, settings });

    const plain = encodeSeedShare(77, {});
    expect(plain).toBe("W25");
    expect(plain).toHaveLength(3);
  });

  it("uses the same clean settings as the rest of the page", () => {
    const raw = { land: 0.404, continents: 0, temperature: 0, rain: 5, age: 0.5 };
    expect(decodeSeedShare(encodeSeedShare(9, raw)!)).toEqual({ seed: 9, settings: cleanSettings(raw) });
    expect(decodeSeedShare(encodeSeedShare(9, raw)!)).toEqual({ seed: 9, settings: { land: 0.4, continents: 1, rain: 1 } });
  });

  it("refuses bad seeds and bad codes", () => {
    for (const seed of [-1, 1.5, 0x1_0000_0000, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(encodeSeedShare(seed)).toBeNull();
      expect(seedShareSearch(seed)).toBeNull();
      expect(seedShareLink(seed)).toBeNull();
    }
    for (const bad of ["", "hello", "G5-16-2", "W", "W16-", "W16-w.1", "W000001", "W1z141z4", "w16", "W16-w."]) {
      expect(decodeSeedShare(bad)).toBeNull();
    }
    expect(decodeSeedShare("W1z141z3")).toEqual({ seed: 0xffff_ffff, settings: {} });
  });

  it("makes a seed link the page can read, keeping unrelated parts of the address", () => {
    expect(seedShareSearch(42, { land: 0.4, continents: 2 })).toBe("?seed=42&land=0.4&continents=2");
    expect(seedShareSearch(42)).toBe("?seed=42");

    expect(seedShareLink(42, { rain: -0.5 })).toBe("?seed=42&rain=-0.5");
    expect(seedShareLink(42, { land: 0.4 }, "https://example.test/play/")).toBe("https://example.test/play/?seed=42&land=0.4");
    expect(seedShareLink(42, {}, "https://example.test/play/?foo=1&seed=9&land=0.6#top")).toBe("https://example.test/play/?foo=1&seed=42#top");
    expect(seedShareLink(42, { rain: 0 }, "https://example.test/play/?rain=1#top")).toBe("https://example.test/play/?seed=42#top");
  });

  it("reads a shared link back and ignores a missing or invalid seed", () => {
    const settings = { land: 0.25, continents: 5, temperature: 0.35, rain: -1, age: 0.9 };
    const search = seedShareSearch(77, settings)!;
    expect(readSeedShare(search)).toEqual({ seed: 77, settings });
    expect(readSeedShare("?seed=7")).toEqual({ seed: 7, settings: {} });
    expect(readSeedShare("?seed=4294967295&land=9")).toEqual({ seed: 0xffff_ffff, settings: { land: 0.6 } });
    expect(readSeedShare("")).toBeNull();
    expect(readSeedShare("?land=0.4")).toBeNull();
    expect(readSeedShare("?seed=abc&land=0.4")).toBeNull();
    expect(readSeedShare("?seed=-1")).toBeNull();
  });
});

test("a new run gets its own history seed, and seeds read plainly", () => {
  expect(freshHistorySeed((into) => into.set([123456]))).toBe(123456);
  expect(seedsText(42, undefined)).toBe("Seed 42");
  expect(seedsText(42, 42)).toBe("Seed 42");
  expect(seedsText(42, 7)).toBe("Seed 42, history 7");
});
