import type { Speed } from "./contract";

/** The page draws at most this many frames a second. */
const FRAMES_PER_SECOND = 30;

/** How many years go into one frame at a speed: one, until the speed is more than the page can draw. */
export function yearsPerFrame(speed: Speed): number {
  return Math.max(1, Math.ceil(speed / FRAMES_PER_SECOND));
}

/** Decides when the next years are due. Up to 25 years a second, years come one at a time, so each
 * one is seen on the map. At 100 a second a frame holds a few years. A page that cannot keep up
 * gets a slower clock, never a leap. Speed never changes the length of a tick, only how many run. */
export class Pacer {
  #speed: Speed = 0;
  #owed = 0;
  #last = 0;

  setSpeed(speed: Speed, now: number): void {
    this.#speed = speed;
    this.#owed = 0;
    this.#last = now;
  }

  /** Call regularly. Returns how many years are due now, 0 when none is. */
  due(now: number): number {
    const most = yearsPerFrame(this.#speed);
    // This many years may wait for their turn, so one slow picture does not slow the clock.
    this.#owed = Math.min(most + 1, this.#owed + ((now - this.#last) / 1000) * this.#speed);
    this.#last = now;
    if (this.#owed < 1) return 0;
    const years = Math.min(most, Math.floor(this.#owed));
    this.#owed -= years;
    return years;
  }
}
