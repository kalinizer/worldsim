import type { Speed } from "./contract";

/** This many years may wait for their turn, so one slow picture does not slow the clock. */
const MOST_OWED = 2;

/** Decides when the next year is due. Years come one at a time, so each one is seen on the map.
 * A page that cannot keep up gets a slower clock, never a leap. */
export class Pacer {
  #speed: Speed = 0;
  #owed = 0;
  #last = 0;

  setSpeed(speed: Speed, now: number): void {
    this.#speed = speed;
    this.#owed = 0;
    this.#last = now;
  }

  /** Call regularly. Returns whether a year is due now. */
  due(now: number): boolean {
    this.#owed = Math.min(MOST_OWED, this.#owed + ((now - this.#last) / 1000) * this.#speed);
    this.#last = now;
    if (this.#owed < 1) return false;
    this.#owed -= 1;
    return true;
  }
}
