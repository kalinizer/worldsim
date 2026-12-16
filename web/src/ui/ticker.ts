import type { HistoryEvent } from "../contract";
import type { Store } from "../store";
import { splitYear } from "../year";
import { dot, element, make } from "./dom";
import { eventColor, eventText } from "./text";

const ROWS = 3;

/** The three newest events. At the fastest speed only major ones, so there is time to read them. */
export class Ticker {
  readonly #list = element("ticker-list");
  #shown = "none";

  update(store: Store, majorOnly: boolean): void {
    const rows: HistoryEvent[] = [];
    for (let index = store.events.length - 1; index >= 0 && rows.length < ROWS; index--) {
      const event = store.events[index]!;
      if (event.major || !majorOnly) rows.push(event);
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
          {},
          make("span", { class: "when caption" }, `${number} ${era}`),
          dot(eventColor(event, store)),
          eventText(event.text),
        );
      }),
    );
  }
}
