/** 0015: how long the world has been watched: only time with the page in view counts. */
export class WatchClock {
  #total = 0;
  #since: number | null;

  constructor(now: number, visible: boolean) {
    this.#since = visible ? now : null;
  }

  /** The page was hidden or shown. */
  seen(now: number, visible: boolean): void {
    if (!visible && this.#since !== null) {
      this.#total += now - this.#since;
      this.#since = null;
    } else if (visible && this.#since === null) {
      this.#since = now;
    }
  }

  ms(now: number): number {
    return this.#total + (this.#since === null ? 0 : now - this.#since);
  }
}

/** "under a minute", "12 min", "2 h 5 min". */
export function watchedText(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "under a minute";
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes % 60} min`;
}
