/** Years have no gap: 1 is 1 CE, 0 is 1 BCE, -1 is 2 BCE. */
export function splitYear(year: number): { number: string; era: "BCE" | "CE" } {
  const count = year > 0 ? year : 1 - year;
  return { number: count.toLocaleString("en-US"), era: year > 0 ? "CE" : "BCE" };
}
