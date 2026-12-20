import type { Feature, World } from "../feature";
import { make, refill } from "../ui/dom";
import { eventIcon } from "../ui/icons";
import { eventText } from "../ui/text";
import { formatYear } from "../year";
import { awaySummary, realmsLine } from "./away-logic";
import "./away.css";

/** 0035: when the tab comes back after a while, a short card says what happened in the years away. */
export function setUp(world: World): Feature {
  const card = make("aside", { id: "away", class: "panel aw-card", "aria-live": "polite", "aria-label": "While you were away", hidden: true });
  document.body.append(card);
  let left: { at: number; year: number } | null = null;

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      left = { at: performance.now(), year: world.store.year };
      return;
    }
    if (!left) return;
    const summary = awaySummary(world.store.events, world.store.civs, left.year, world.store.year, performance.now() - left.at);
    const since = left.year;
    left = null;
    if (!summary) return;
    const close = make("button", { type: "button", class: "aw-close", "aria-label": "Close" }, "×");
    close.addEventListener("click", () => (card.hidden = true));
    const list = make("ol", { class: "aw-events" });
    for (const event of summary.top) {
      const open = make("button", { type: "button", class: "aw-event" }, eventIcon(event.type), make("span", { class: "aw-year" }, formatYear(event.year)), eventText(event.text));
      open.addEventListener("click", () => {
        card.hidden = true;
        world.showEvent(event);
      });
      list.append(make("li", {}, open));
    }
    const line = realmsLine(summary);
    refill(
      card,
      make("h3", {}, "While you were away"),
      make("p", { class: "aw-span" }, `${summary.years} years passed, from ${formatYear(since)} to ${formatYear(world.store.year)}.`),
      ...(line ? [make("p", { class: "aw-realms" }, line)] : []),
      ...(summary.top.length ? [list] : [make("p", { class: "aw-realms" }, "Nothing great happened.")]),
      close,
    );
    card.hidden = false;
  });

  return {
    key(key) {
      if (key === "escape" && !card.hidden) {
        card.hidden = true;
        return true;
      }
      return false;
    },
  };
}
