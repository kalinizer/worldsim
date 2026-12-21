import type { Feature, World } from "../feature";
import { make } from "../ui/dom";
import { plainText } from "../ui/text";
import { ARROW_MS, edgeArrow } from "./offscreen-logic";
import "./offscreen.css";

/** 0916: when a great event happens off the screen, an arrow at the edge points to it for a few
 * seconds. Clicking it looks there. */
export function setUp(world: World): Feature {
  const { info } = world;
  const box = make("div", { class: "offscreen", "aria-live": "polite" });
  document.body.append(box);
  const shown: { el: HTMLElement; until: number; region: number }[] = [];

  function place(): void {
    const view = world.map.camera.bounds;
    const now = performance.now();
    for (let i = shown.length - 1; i >= 0; i--) {
      const arrow = shown[i]!;
      const spot = info.regions[arrow.region - 1];
      const at = spot ? edgeArrow(spot, view, info.width) : null;
      if (!at || now > arrow.until) {
        arrow.el.remove();
        shown.splice(i, 1);
        continue;
      }
      arrow.el.style.left = `${(at.fx * 100).toFixed(2)}%`;
      arrow.el.style.top = `${(at.fy * 100).toFixed(2)}%`;
      (arrow.el.firstChild as HTMLElement).style.transform = `rotate(${at.angle}rad)`;
    }
  }

  return {
    frame(changes, view) {
      if (changes && view.live) {
        for (const event of changes.events) {
          if (!event.major || !event.region || shown.length >= 3) continue;
          const spot = info.regions[event.region - 1];
          if (!spot || !edgeArrow(spot, world.map.camera.bounds, info.width)) continue;
          const el = make("button", { type: "button", class: "offscreen-arrow", title: plainText(event.text), "aria-label": `Off screen: ${plainText(event.text)}` }, make("span", { class: "offscreen-tip", "aria-hidden": "true" }, "➤"));
          el.addEventListener("click", () => {
            world.jumpTo(event.region);
            el.remove();
          });
          box.append(el);
          shown.push({ el, until: performance.now() + ARROW_MS, region: event.region });
        }
      }
      if (shown.length) place();
    },
  };
}
