import { expect, test } from "vitest";
import { WatchClock, watchedText } from "../src/features/watch-clock";

test("only time with the page in view counts as watched", () => {
  const clock = new WatchClock(0, true);
  expect(clock.ms(1000)).toBe(1000);
  clock.seen(1000, false);
  expect(clock.ms(50_000)).toBe(1000);
  clock.seen(50_000, true);
  clock.seen(50_000, true);
  expect(clock.ms(51_000)).toBe(2000);
  expect(new WatchClock(0, false).ms(9000)).toBe(0);
});

test("watched time reads in hours and minutes", () => {
  expect(watchedText(59_999)).toBe("under a minute");
  expect(watchedText(12 * 60_000)).toBe("12 min");
  expect(watchedText(125 * 60_000)).toBe("2 h 5 min");
});
