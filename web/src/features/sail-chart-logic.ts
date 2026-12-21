/** The Age of Sail, in the contract's ages. */
export const SAIL = 3;
/** Cells between chart lines. */
export const CHART_STEP = 48;

/** 0990: cells on a navigator's grid: every `CHART_STEP`th column and row, drawn as dots two cells
 * apart so the lines stay light. */
export function chartLines(width: number, height: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const onLine = (x % CHART_STEP === 0 && y % 2 === 0) || (y % CHART_STEP === 0 && x % 2 === 0);
      if (onLine) out.push(y * width + x);
    }
  }
  return out;
}
