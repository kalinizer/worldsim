import { expect, test } from "vitest";
import { famineRegions, isFamine, WILTED } from "../src/features/famine-logic";
import { paintSprite } from "../src/sprites/paint";

const event = (year: number, region: number, type: number, text: string) => ({ year, region, type, text });

test("famines are told by collapse events about hunger", () => {
  expect(isFamine({ type: 4, text: "Famine followed the dry years in *Ura*." })).toBe(true);
  expect(isFamine({ type: 7, text: "Since the famine, *Ura* keeps bread for guests." })).toBe(false);
  expect(isFamine({ type: 4, text: "*Ura* fell apart." })).toBe(false);
});

test("markers stand fifteen years, one per region", () => {
  const events = [event(80, 2, 4, "Famine struck *A*."), event(90, 3, 4, "The poor went hungry in *B*."), event(95, 3, 4, "Famine in *B* again.")];
  expect(famineRegions(events, 100)).toEqual([3]);
  expect(famineRegions(events, 92)).toEqual([3, 2]);
  expect(() => paintSprite(WILTED, "#ff0000", "#880000")).not.toThrow();
});
