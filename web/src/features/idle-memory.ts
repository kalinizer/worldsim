import type { Feature, World } from "../feature";
import { make, refill } from "../ui/dom";
import { eventIcon } from "../ui/icons";
import { eventText } from "../ui/text";
import { formatYear } from "../year";
import { agoText, IDLE_SECONDS, pickMemory, SHOW_SECONDS } from "./idle-memory-logic";
import "./idle-memory.css";

/** While the world stands paused and nobody touches the page, an old event comes back now and then. */
export function setUp(world: World): Feature {
  const card = make("aside", { id: "idle-memory", class: "panel im-card", "aria-live": "polite", hidden: true });
  document.body.append(card);
  let stillSince = performance.now();
  let shownAt = 0;
  let turn = 0;

  const wake = (): void => {
    stillSince = performance.now();
    if (!card.hidden) card.hidden = true;
  };
  for (const type of ["pointerdown", "keydown", "wheel"] as const) window.addEventListener(type, wake, { passive: true });

  const show = (now: number): void => {
    const event = pickMemory(world.store.events, world.store.year, world.info.seed, turn++);
    if (!event) return;
    shownAt = now;
    const open = make("button", { type: "button", class: "im-open" }, eventIcon(event.type), eventText(event.text));
    open.addEventListener("click", () => {
      card.hidden = true;
      world.showEvent(event);
    });
    refill(card, make("p", { class: "im-when" }, `On this day, ${agoText(world.store.year, event.year)} (${formatYear(event.year)})`), open);
    card.hidden = false;
  };

  window.setInterval(() => {
    const now = performance.now();
    if (world.speed() !== 0 || document.hidden) {
      stillSince = now;
      card.hidden = true;
      return;
    }
    if (now - stillSince < IDLE_SECONDS * 1000) return;
    if (card.hidden || now - shownAt > SHOW_SECONDS * 1000) show(now);
  }, 1000);

  return {};
}
