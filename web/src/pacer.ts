import type { Speed } from "./contract";

/** Decides how many years are due. Time lost to slow ticks is dropped, years never are. */
export class Pacer {
  #speed: Speed = 0;
  #owed = 0;
  #last = 0;

  setSpeed(speed: Speed, now: number): void {
    this.#speed = speed;
    this.#owed = 0;
    this.#last = now;
  }

  /** Call regularly. `runYear` is called once per due year, until `budgetMs` is used up. */
  run(clock: () => number, budgetMs: number, runYear: () => void): number {
    const start = clock();
    this.#owed += ((start - this.#last) / 1000) * this.#speed;
    this.#last = start;

    let years = 0;
    while (this.#owed >= 1) {
      runYear();
      years += 1;
      this.#owed -= 1;
      if (clock() - start >= budgetMs) {
        // Running late: slow down instead of building up a backlog.
        this.#owed %= 1;
        break;
      }
    }
    return years;
  }
}
