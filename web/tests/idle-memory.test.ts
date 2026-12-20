import { expect, test } from "vitest";
import type { HistoryEvent } from "../src/contract";
import { agoText, MEMORABLE, pickMemory } from "../src/features/idle-memory-logic";

const event = (id: number, year: number, importance: number) => ({ id, year, importance, text: `e${id}` }) as HistoryEvent;

test("only old, important events come back, and the same turn gives the same one", () => {
  const events = [event(1, 100, 90), event(2, 980, 95), event(3, 200, MEMORABLE - 1), event(4, 300, 70)];
  const picked = pickMemory(events, 1000, 42, 0);
  expect([1, 4]).toContain(picked?.id);
  expect(pickMemory(events, 1000, 42, 0)).toBe(picked);
  const seen = new Set([0, 1, 2, 3, 4, 5, 6, 7].map((turn) => pickMemory(events, 1000, 42, turn)?.id));
  expect(seen).toEqual(new Set([1, 4]));
  expect(pickMemory([event(1, 990, 90)], 1000, 42, 0)).toBeUndefined();
});

test("ages read as plain words", () => {
  expect(agoText(1000, 999)).toBe("1 year ago");
  expect(agoText(2000, 0)).toBe("2,000 years ago");
});
