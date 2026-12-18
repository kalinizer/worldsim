import { expect, test } from "vitest";
import { lifespan } from "../src/ui/facts";

test("a fallen realm lived from its founding to its end", () => {
  expect(lifespan({ foundedYear: -2400, endedYear: -1988 }, 100)).toEqual({ from: -2400, to: -1988, years: 412 });
});

test("a living realm counts up to now", () => {
  expect(lifespan({ foundedYear: 300, endedYear: null }, 1000)).toEqual({ from: 300, to: null, years: 700 });
});
