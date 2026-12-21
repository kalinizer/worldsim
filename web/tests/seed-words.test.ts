import { expect, test } from "vitest";
import { SEED_WORD_COUNT, seedWords, wordsSeed } from "../src/seed-words";
import { parseSeed } from "../src/seed";

test("each byte has its own word", () => {
  expect(SEED_WORD_COUNT).toBe(256);
  const all = new Set<string>();
  for (let byte = 0; byte < 256; byte++) all.add(seedWords(byte).split("-")[3]!);
  expect(all.size).toBe(256);
});

test("words round trip for many seeds", () => {
  for (const seed of [0, 1, 42, 255, 256, 65_535, 123_456_789, 0xffff_ffff]) {
    const words = seedWords(seed);
    expect(words.split("-")).toHaveLength(4);
    expect(wordsSeed(words)).toBe(seed);
    expect(parseSeed(words)).toBe(seed);
  }
});

test("words are forgiving about case and spacing, strict about the rest", () => {
  const words = seedWords(42);
  expect(wordsSeed(words.toUpperCase().replaceAll("-", " "))).toBe(42);
  expect(wordsSeed("amber river falcon")).toBeNull();
  expect(wordsSeed("amber river falcon notaword")).toBeNull();
  expect(parseSeed("42")).toBe(42);
  expect(parseSeed("4294967296")).toBeNull();
});
