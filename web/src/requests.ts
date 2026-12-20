/** How long a detail request may wait for the worker before it gives up. */
export const REQUEST_TIMEOUT_MS = 10_000;

interface Waiting<T> {
  resolve: (answer: T) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** Hands out request ids, starting after `first`, so they never collide with another caller's. */
export function idSource(first = 0): () => number {
  let last = first;
  return () => ++last;
}

/**
 * Requests to the worker that resolve with the answer for their id. A request
 * that is never answered rejects after `timeout` ms and is forgotten; `fail`
 * rejects everything still waiting, as when the worker reported an error or died.
 */
export class Requests<T> {
  readonly #send: (requestId: number, payload: number) => void;
  readonly #ids: () => number;
  readonly #timeout: number;
  readonly #waiting = new Map<number, Waiting<T>>();

  constructor(send: (requestId: number, payload: number) => void, ids: () => number = idSource(), timeout = REQUEST_TIMEOUT_MS) {
    this.#send = send;
    this.#ids = ids;
    this.#timeout = timeout;
  }

  /** Sends a request about `payload` (a realm or city id) and settles with its answer. */
  ask(payload: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const requestId = this.#ids();
      const timer = setTimeout(() => {
        this.#waiting.delete(requestId);
        reject(new Error("The core did not answer."));
      }, this.#timeout);
      this.#waiting.set(requestId, { resolve, reject, timer });
      this.#send(requestId, payload);
    });
  }

  /** The answer for `requestId`, or false when nobody is waiting for it. */
  answer(requestId: number, answer: T): boolean {
    const waiting = this.#waiting.get(requestId);
    if (!waiting) return false;
    this.#waiting.delete(requestId);
    clearTimeout(waiting.timer);
    waiting.resolve(answer);
    return true;
  }

  /** Rejects everything still waiting. Late answers are ignored. */
  fail(reason: string): void {
    const waiting = [...this.#waiting.values()];
    this.#waiting.clear();
    for (const one of waiting) {
      clearTimeout(one.timer);
      one.reject(new Error(reason));
    }
  }
}
