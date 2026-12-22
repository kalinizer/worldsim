import { afterEach, describe, expect, it } from "vitest";
import { centuryStart } from "../src/ui/chronicle-voice";
import { firstWriting, loadYearZero, saveYearZero } from "../src/ui/year-zero";
import { centuryOf, formatCentury, formatYear, setYearZero } from "../src/year";

describe("counting years from the first written records (0010)", () => {
  afterEach(() => setYearZero(null));
  it("finds the first written records in the chronicle", () => {
    const events = [
      { type: 3, year: -2400, text: "*Ur* learned to irrigate their fields." },
      { type: 3, year: -1800, text: "*Ur* learned to keep written records." },
      { type: 3, year: -1700, text: "*Kish* learned to keep written records." },
    ];
    expect(firstWriting(events)).toBe(-1800);
    expect(firstWriting(events.slice(0, 1))).toBeNull();
  });
  it("counts BW and AW from that year, and back to the common era", () => {
    setYearZero(-1800);
    expect(formatYear(-1800)).toBe("1 AW");
    expect(formatYear(-1801)).toBe("1 BW");
    expect(formatYear(200)).toBe("2,001 AW");
    expect(formatCentury(centuryOf(-1800))).toBe("1st century AW");
    expect(centuryStart(centuryOf(-1750))).toBe(-1800);
    expect(centuryStart(centuryOf(-1650))).toBe(-1700);
    setYearZero(null);
    expect(formatYear(-1800)).toBe("1,801 BCE");
    expect(centuryStart(1)).toBe(1);
  });
  it("remembers the choice, and reads broken storage as off", () => {
    const shelf = new Map<string, string>();
    const storage = { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => void shelf.set(k, v) };
    expect(loadYearZero(storage)).toBe(false);
    saveYearZero(true, storage);
    expect(loadYearZero(storage)).toBe(true);
    expect(loadYearZero(null)).toBe(false);
  });
});
