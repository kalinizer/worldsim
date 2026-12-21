import type { Flock, FromWorker, GodAct, GodFrame, GodSetup, Outcome, PastAct, Quote, Report, SkipGoal, ToWorker } from "./contract";

export interface SkipEnd {
  report: Report | null;
  /** Why it stopped early, or empty. */
  reason: string;
}

/** How long the core has to answer a question about the god game before the page gives up on it. */
export const GOD_TIMEOUT_MS = 15_000;

interface Query<T> {
  resolve: (answer: T) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** Talks to the worker about the god game. The core decides everything, this only asks. */
export class GodLink {
  /** The newest frame, or null while nobody plays god. */
  frame: GodFrame | null = null;
  /** Everything done so far. With the seed, this is the whole saved game. */
  acts: readonly PastAct[] = [];
  skipping = false;
  readonly #send: (message: ToWorker) => void;
  readonly #waiting = new Map<number, Query<never>>();
  readonly #enders: ((end: SkipEnd) => void)[] = [];
  readonly #timeout: number;
  #last = 0;

  constructor(
    readonly setup: GodSetup,
    readonly seed: number,
    send: (message: ToWorker) => void,
    timeout = GOD_TIMEOUT_MS,
  ) {
    this.#send = send;
    this.#timeout = timeout;
  }

  act(act: GodAct): Promise<Outcome> {
    return this.#ask((requestId) => ({ kind: "act", requestId, act }));
  }

  quote(act: GodAct): Promise<Quote> {
    return this.#ask((requestId) => ({ kind: "quote", requestId, act }));
  }

  /** The player's people now, and in a history without one of the acts. */
  whatIf(without: number): Promise<{ here: Flock | null; there: Flock | null }> {
    return this.#ask((requestId) => ({ kind: "whatIf", requestId, without }));
  }

  skip(years: number, goal: SkipGoal): void {
    this.skipping = true;
    this.#send({ kind: "skip", years, goal });
  }

  stop(): void {
    this.#send({ kind: "stopSkip" });
  }

  whenSkipped(listener: (end: SkipEnd) => void): void {
    this.#enders.push(listener);
  }

  /**
   * Gives up on every question still waiting for the core, as when the worker
   * reported an error or went away. Late answers are then simply ignored.
   */
  fail(reason: string): void {
    this.skipping = false;
    const waiting = [...this.#waiting.values()];
    this.#waiting.clear();
    for (const query of waiting) {
      clearTimeout(query.timer);
      query.reject(new Error(reason));
    }
  }

  /** Takes a message from the worker. Returns whether it was about the god game. */
  receive(message: FromWorker): boolean {
    switch (message.kind) {
      case "acted":
        this.acts = message.acts;
        this.#answer(message.requestId, message.outcome);
        return true;
      case "quote":
        this.#answer(message.requestId, message.quote);
        return true;
      case "whatIf":
        this.#answer(message.requestId, { here: message.here, there: message.there });
        return true;
      case "skipped":
        this.skipping = false;
        for (const ender of this.#enders) ender({ report: message.report, reason: message.reason });
        return true;
      default:
        return false;
    }
  }

  #ask<T>(message: (requestId: number) => ToWorker): Promise<T> {
    return new Promise((resolve, reject) => {
      const requestId = ++this.#last;
      const timer = setTimeout(() => {
        this.#waiting.delete(requestId);
        reject(new Error("The core did not answer."));
      }, this.#timeout);
      this.#waiting.set(requestId, { resolve: resolve as (answer: never) => void, reject, timer });
      this.#send(message(requestId));
    });
  }

  #answer(requestId: number, answer: unknown): void {
    const query = this.#waiting.get(requestId);
    if (!query) return;
    this.#waiting.delete(requestId);
    clearTimeout(query.timer);
    query.resolve(answer as never);
  }
}
