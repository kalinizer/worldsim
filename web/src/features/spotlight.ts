import type { Feature, World } from "../feature";

const ICON = "M9 2v2M9 14v2M2 9h2M14 9h2M9 6a3 3 0 1 0 0 6a3 3 0 1 0 0-6";

/** 0896: S dims every land but the selected realm's, so one story stands out. */
export function setUp(world: World): Feature {
  const tool = world.addTool("Spotlight on the selected realm", "s", ICON, () => toggle());
  tool.setAttribute("aria-pressed", "false");
  function toggle(): void {
    const on = !world.map.spotlit;
    world.map.spotlight(on);
    tool.setAttribute("aria-pressed", String(on));
  }
  return {};
}
