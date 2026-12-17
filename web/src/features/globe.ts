import type { Feature, World } from "../feature";

const ICON = "M9 2a7 7 0 1 0 0 14A7 7 0 0 0 9 2M2 9h14M9 2c-4.4 4-4.4 10 0 14M9 2c4.4 4 4.4 10 0 14";

/** A button for the world as a ball. Zooming out from the whole map leads there too. */
export function setUp({ map, addTool }: World): Feature {
  // Without a graphics card for 3D the flat map is all there is.
  if (!map.canGoDeep) return {};
  const toggle = () => map.setGlobe(!map.onGlobe);
  const button = addTool("Globe", "e", ICON, toggle);
  map.whenGlobe((on) => {
    button.setAttribute("aria-pressed", String(on));
    document.body.classList.toggle("on-globe", on);
  });
  return {
    key(key) {
      if (key !== "e") return false;
      toggle();
      return true;
    },
  };
}
