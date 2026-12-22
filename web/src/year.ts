/**
 * 0010: the year the count starts from. By default the common era; the watcher can count from the
 * world's own first written records instead: that year is 1 AW (after writing), the one before 1 BW.
 */
let offset = 0;
let eras: readonly [string, string] = ["BCE", "CE"];

/** Counts from the year given, as 1 AW, or from the common era again with null. */
export function setYearZero(firstYear: number | null): void {
  offset = firstYear === null ? 0 : firstYear - 1;
  eras = firstYear === null ? ["BCE", "CE"] : ["BW", "AW"];
}

/** How far the count is moved from the common era, in years. 0 for the common era. */
export const yearOffset = (): number => offset;

/** Years have no gap: 1 is 1 CE, 0 is 1 BCE, -1 is 2 BCE. */
export function splitYear(year: number): { number: string; era: string } {
  const shifted = year - offset;
  const count = shifted > 0 ? shifted : 1 - shifted;
  return { number: count.toLocaleString("en-US"), era: shifted > 0 ? eras[1] : eras[0] };
}

export function formatYear(year: number): string {
  const { number, era } = splitYear(year);
  return `${number} ${era}`;
}

/** Numbers centuries so that they sort in time order: -1 is the 1st century BCE, 1 is the 1st CE. */
export function centuryOf(year: number): number {
  const shifted = year - offset;
  return shifted > 0 ? Math.ceil(shifted / 100) : -Math.ceil((1 - shifted) / 100);
}

export function formatCentury(century: number): string {
  const count = Math.abs(century);
  const ending = count % 100 > 10 && count % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][count % 10] ?? "th");
  return `${count}${ending} century ${century > 0 ? eras[1] : eras[0]}`;
}
