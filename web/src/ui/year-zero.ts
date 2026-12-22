// 0010: whether the watcher counts years from the world's own first written records, and the
// year those records began, read from the chronicle.

export const YEAR_ZERO_KEY = "world-history.year-zero";
/** The discovery line the core writes when a realm first keeps written records. */
export const WRITING = "learned to keep written records";

export function loadYearZero(storage: Pick<Storage, "getItem"> | null): boolean {
  try {
    return storage?.getItem(YEAR_ZERO_KEY) === "writing";
  } catch {
    return false;
  }
}

export function saveYearZero(on: boolean, storage: Pick<Storage, "setItem"> | null): void {
  try {
    storage?.setItem(YEAR_ZERO_KEY, on ? "writing" : "common");
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}

/** The year of the first written records among these events, or null if none kept records yet. */
export function firstWriting(events: Iterable<{ type: number; year: number; text: string }>): number | null {
  for (const event of events) if (event.type === 3 && event.text.includes(WRITING)) return event.year;
  return null;
}
