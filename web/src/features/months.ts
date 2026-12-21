import type { Feature, World } from "../feature";
import { SUMMER, seasonAngleAt } from "../map/season";
import { MONTH_ZOOM, monthAt, townInView } from "./months-logic";

/** 0033: beside the year, the month, but only while the camera is close to a town. */
export function setUp(world: World): Feature {
  const { map, info, store } = world;
  const label = document.getElementById("month");
  if (!label) return {};
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  function update(): void {
    const { scale, bounds } = map.camera;
    const x = (bounds.left + bounds.right) / 2;
    const y = (bounds.top + bounds.bottom) / 2;
    const town = scale >= MONTH_ZOOM ? townInView(store.standing.values(), x, y, info.width) : null;
    label!.hidden = town === null;
    if (town === null) return;
    const angle = still.matches ? SUMMER : seasonAngleAt(performance.now() / 1000);
    const text = monthAt(angle);
    if (label!.textContent !== text) label!.textContent = text;
  }

  setInterval(() => {
    if (!document.hidden) update();
  }, 400);
  return { draw: update };
}
