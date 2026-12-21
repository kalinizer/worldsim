import type { HistoryEvent } from "../contract";
import type { Store } from "../store";
import { make } from "./dom";
import { eventText } from "./text";
import { formatYear } from "../year";

/**
 * Under an event: why it happened, and a link to the earlier event that led to it.
 * Returns null when the core knows neither. `open` shows the earlier event the way the
 * chronicle shows any event.
 */
export function whyLine(event: HistoryEvent, store: Store, open: (earlier: HistoryEvent) => void, chain = false): HTMLElement | null {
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
  const line = make("p", { class: "why" }, ...parts);
  // 0820: with `chain`, the causes before the cause follow as small linked cards, nearest first.
  const before = chain && earlier ? causeChain(earlier, (id) => store.event(id)) : [];
  if (before.length === 0) return line;
  const cards = before.map((cause) => {
    const card = make("button", { type: "button", class: "why-card", "data-key": `chain-${cause.id}`, title: "Open this earlier event" }, make("small", {}, formatYear(cause.year)), eventText(cause.text));
    card.addEventListener("click", () => open(cause));
    return make("li", {}, card);
  });
  return make("div", { class: "why-wrap" }, line, make("ol", { class: "why-chain", "aria-label": "What led to it, further back" }, ...cards));
}

/** Most earlier links a chain shows. */
export const CHAIN_MOST = 5;

/** 0820: the causes of `event`'s cause and further back, nearest first, stopping at a loop or after `CHAIN_MOST`. */
export function causeChain(event: Pick<HistoryEvent, "id" | "cause">, find: (id: number) => HistoryEvent | undefined): HistoryEvent[] {
  const out: HistoryEvent[] = [];
  const seen = new Set([event.id]);
  let next = event.cause ? find(event.cause) : undefined;
  while (next && !seen.has(next.id) && out.length < CHAIN_MOST) {
    out.push(next);
    seen.add(next.id);
    next = next.cause ? find(next.cause) : undefined;
  }
  return out;
}
