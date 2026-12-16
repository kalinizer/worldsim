import type { HistoryEvent } from "../contract";
import type { Store } from "../store";
import { splitYear } from "../year";
import { dot, element, make } from "./dom";
import { eventColor, eventText } from "./text";

const ROWS = 3;
/** An epoch event stays in the list this long (milliseconds) at high speed, even when newer ones arrive. */
const EPOCH_HOLD = 6000;

/** The three newest events. At the fastest speed only major ones, so there is time to read them. */
export class Ticker {
  readonly #list = element("ticker-list");
  #shown = "none";
  #seen = 0;
  #held: { event: HistoryEvent; at: number } | null = null;

  update(store: Store, majorOnly: boolean): void {
    const rows: HistoryEvent[] = [];
    const clock = performance.now();
    for (let index = store.events.length - 1; index >= 0 && store.events[index]!.id > this.#seen; index--) {
      const event = store.events[index]!;
      if (event.epoch) this.#held = { event, at: clock };
    }
    this.#seen = store.events.at(-1)?.id ?? 0;
    if (this.#held && clock - this.#held.at > EPOCH_HOLD) this.#held = null;
    for (let index = store.events.length - 1; index >= 0 && rows.length < ROWS; index--) {
      const event = store.events[index]!;
      if (event.major || !majorOnly) rows.push(event);
    }
    const held = majorOnly ? this.#held?.event : undefined;
    if (held && !rows.includes(held)) {
      rows.pop();
      rows.push(held);
      rows.sort((a, b) => b.id - a.id);
    }
    const key = rows.map((event) => event.id).join();
    if (key === this.#shown) return;
    this.#shown = key;
    if (rows.length === 0) {
      this.#list.replaceChildren(make("li", { class: "empty" }, "Nothing has happened yet. Press play to start history."));
      return;
    }
    this.#list.replaceChildren(
      ...rows.map((event) => {
        const { number, era } = splitYear(event.year);
        return make(
          "li",
          event.epoch ? { class: "epoch" } : {},
          make("span", { class: "when caption" }, `${number} ${era}`),
          dot(eventColor(event, store)),
          eventText(event.text),
        );
      }),
    );
  }
}
