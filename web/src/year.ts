/** Years have no gap: 1 is 1 CE, 0 is 1 BCE, -1 is 2 BCE. */
export function splitYear(year: number): { number: string; era: "BCE" | "CE" } {
  const count = year > 0 ? year : 1 - year;
  return { number: count.toLocaleString("en-US"), era: year > 0 ? "CE" : "BCE" };
}

export function formatYear(year: number): string {
  const { number, era } = splitYear(year);
  return `${number} ${era}`;
}

/** Numbers centuries so that they sort in time order: -1 is the 1st century BCE, 1 is the 1st CE. */
export function centuryOf(year: number): number {
  return year > 0 ? Math.ceil(year / 100) : -Math.ceil((1 - year) / 100);
}

export function formatCentury(century: number): string {
  const count = Math.abs(century);
  const ending = count % 100 > 10 && count % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][count % 10] ?? "th");
  return `${count}${ending} century ${century > 0 ? "CE" : "BCE"}`;
}
