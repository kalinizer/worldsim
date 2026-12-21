/** 0019: years the watcher marked on the timeline, to jump back to. */

/** The most marks kept; the oldest mark goes first. */
export const MOST_MARKS = 12;

/** The marks with `year` added once, by decade, oldest year first. A full list drops the mark set
 * longest ago. */
export function addMark(marks: readonly { year: number; at: number }[], year: number, at: number): { year: number; at: number }[] {
  const decade = Math.floor(year / 10) * 10;
  if (marks.some((m) => m.year === decade)) return [...marks];
  let next = [...marks, { year: decade, at }];
  if (next.length > MOST_MARKS) {
    const oldest = next.reduce((a, b) => (b.at < a.at ? b : a));
    next = next.filter((m) => m !== oldest);
  }
  return next.sort((a, b) => a.year - b.year);
}
