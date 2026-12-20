import type { HistoryEvent } from "../contract";
import type { Feature, World } from "../feature";
import "./quake-shake.css";

const DISASTER = 6;
const SHAKE_MS = 450;

/** 1007: whether an event is an earthquake worth a shake of the screen. */
export function shakes(event: HistoryEvent): boolean {
  return event.type === DISASTER && event.importance >= 40 && /\b(earth)?quake\b/i.test(event.text);
}

/**
 * 1007: a tiny shake of the map when a big earthquake strikes while watching slowly. Reduced
 * motion, from the system or the workshop's reading settings, turns it off in the style sheet.
 */
export function setUp(world: World): Feature {
  const canvas = document.querySelector<HTMLElement>("#map");
  let timer = 0;
  return {
    frame(changes, view) {
      if (!canvas || !changes || !view.live || world.god.skipping || Math.abs(world.speed()) > 5) return;
      if (!changes.events.some(shakes)) return;
      canvas.classList.remove("quake-shake");
      void canvas.offsetWidth;
      canvas.classList.add("quake-shake");
      clearTimeout(timer);
      timer = window.setTimeout(() => canvas.classList.remove("quake-shake"), SHAKE_MS);
    },
  };
}
