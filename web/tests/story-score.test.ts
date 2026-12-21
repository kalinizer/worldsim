import { expect, test } from "vitest";
import { storyScore } from "../src/features/recap-logic";

test("a quiet world scores low, a busy one high, never above 100", () => {
  const quiet = storyScore({ events: [], civs: new Map(), faiths: new Map() } as never);
  expect(quiet).toEqual({ score: 0, word: "Barely begun" });
  const events = Array.from({ length: 400 }, (_, i) => ({ epoch: i < 20, major: true, text: i % 3 ? "The Battle of X" : "x" }));
  const civs = new Map(Array.from({ length: 20 }, (_, i) => [i, { endedYear: 5, stage: 2 }]));
  const faiths = new Map(Array.from({ length: 20 }, (_, i) => [i, {}]));
  const busy = storyScore({ events, civs, faiths } as never);
  expect(busy.score).toBe(100);
  expect(busy.word).toBe("An epic");
});
