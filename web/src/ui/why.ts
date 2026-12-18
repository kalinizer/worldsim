import type { HistoryEvent } from "../contract";
import type { Store } from "../store";
import { make } from "./dom";
import { eventText } from "./text";

/**
 * Under an event: why it happened, and a link to the earlier event that led to it.
 * Returns null when the core knows neither. `open` shows the earlier event the way the
 * chronicle shows any event.
 */
export function whyLine(event: HistoryEvent, store: Store, open: (earlier: HistoryEvent) => void): HTMLElement | null {
  const earlier = event.cause ? store.event(event.cause) : undefined;
  if (!event.why && !earlier) return null;
  const parts: (HTMLElement | null)[] = [];
  if (event.why) parts.push(make("span", { class: "why-text" }, make("span", { class: "label" }, "Why "), event.why));
  if (earlier) {
    const link = make(
      "button",
      { type: "button", class: "link why-cause", "data-key": `cause-${earlier.id}`, title: "Open the earlier event" },
      make("span", { class: "label" }, "Because of "),
      eventText(earlier.text),
    );
    link.addEventListener("click", () => open(earlier));
    parts.push(link);
  }
  return make("p", { class: "why" }, ...parts);
}
