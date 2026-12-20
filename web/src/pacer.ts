import type { Speed } from "./contract";

/** The page draws at most this many frames a second. */
const FRAMES_PER_SECOND = 30;

/** How many years go into one frame at a speed: one, until the speed is more than the page can draw. */
export function yearsPerFrame(speed: Speed): number {
  return Math.max(1, Math.ceil(speed / FRAMES_PER_SECOND));
}

/** How long a change between two running speeds takes, so the map speeds up and slows down
 * instead of snapping. Pausing and starting from a pause are at once. */
export const RAMP_MS = 900;

/** Decides when the next years are due. Up to 25 years a second, years come one at a time, so each
 * one is seen on the map. At 100 a second a frame holds a few years. A page that cannot keep up
 * gets a slower clock, never a leap. Speed never changes the length of a tick, only how many run. */
export class Pacer {
  #speed: Speed = 0;
  #from = 0;
  #rampStart = 0;
  #owed = 0;
  #last = 0;

  setSpeed(speed: Speed, now: number): void {
    const running = this.rate(now);
    this.#from = running > 0 && speed > 0 ? running : speed;
    this.#rampStart = now;
    this.#speed = speed;
    if (speed === 0 || running === 0) this.#owed = 0;
    this.#last = now;
  }

  /** Years per second right now: on the way from the old speed to the new one, evenly by ratio. */
  rate(now: number): number {
    const to = this.#speed;
    const from = this.#from;
    if (from === to || from <= 0 || to <= 0) return to;
    const t = Math.min(1, Math.max(0, (now - this.#rampStart) / RAMP_MS));
    return t >= 1 ? to : from * (to / from) ** t;
  }

  /** Call regularly. Returns how many years are due now, 0 when none is. */
  due(now: number): number {
    const rate = this.rate(now);
    const most = yearsPerFrame(Math.max(rate, 1) as Speed);
    // This many years may wait for their turn, so one slow picture does not slow the clock.
    this.#owed = Math.min(most + 1, this.#owed + ((now - this.#last) / 1000) * rate);
    this.#last = now;
    if (this.#owed < 1) return 0;
    const years = Math.min(most, Math.floor(this.#owed));
    this.#owed -= years;
    return years;
  }
}
