import { describe, expect, it } from "vitest";
import { READING, type Reading, nextReading, readingClasses, readingLabel } from "../src/ui/reading-logic";

describe("chronicle reading modes (0858, 0873, 0926)", () => {
  it("steps through every mode and back to off", () => {
    let mode: Reading = READING[0];
    const seen: Reading[] = [mode];
    for (let i = 0; i < READING.length; i++) seen.push((mode = nextReading(mode)));
    expect(seen).toEqual(["off", "reading", "book", "party", "off"]);
  });
  it("gives each mode its own label and classes", () => {
    expect(new Set(READING.map(readingLabel)).size).toBe(READING.length);
    expect(readingClasses("off")).toEqual([]);
    expect(readingClasses("book")).toEqual(["reading", "book"]);
    expect(readingClasses("party")).toEqual(["party"]);
  });
});
