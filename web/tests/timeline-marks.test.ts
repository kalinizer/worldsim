import { expect, test } from "vitest";
import { addMark, MOST_MARKS } from "../src/features/timeline-marks";

test("marks keep one per decade, oldest year first, and drop the oldest mark when full", () => {
  let marks = addMark([], 1234, 1);
  marks = addMark(marks, 1239, 2);
  marks = addMark(marks, -500, 3);
  expect(marks.map((m) => m.year)).toEqual([-500, 1230]);
  for (let i = 0; i < MOST_MARKS; i++) marks = addMark(marks, 2000 + i * 10, 10 + i);
  expect(marks).toHaveLength(MOST_MARKS);
  expect(marks.some((m) => m.year === 1230)).toBe(false);
});
