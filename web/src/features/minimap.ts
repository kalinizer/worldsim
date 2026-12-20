import type { Feature, View, World } from "../feature";
import { CIV_COLORS, OCEAN_DEEP } from "../map/palette";
import { make } from "../ui/dom";
import { MINI_H, MINI_W, miniToCells, viewBoxes } from "./minimap-logic";
import "./minimap.css";

const ICON = "M2 4h14v10H2zM6 7h4v3H6z";
/** The land on the minimap is painted again at most this often. */
const REPAINT_MS = 2000;

/** A small map of the whole world in realm colors, with the view marked. Click it to look there. */
export function setUp(world: World): Feature {
  const { info } = world;
  const land = make("canvas", { class: "mini-land", width: String(MINI_W), height: String(MINI_H), "aria-hidden": "true" }) as HTMLCanvasElement;
  const box = make("canvas", { class: "mini-box", width: String(MINI_W), height: String(MINI_H) }) as HTMLCanvasElement;
  const panel = make("div", { id: "minimap", class: "panel minimap", role: "button", "aria-label": "Minimap: click to look there", tabindex: "-1", hidden: true }, land, box);
  // In the row of map tools at the bottom right, so it never covers the history ticker.
  (document.querySelector(".map-tools") ?? document.body).prepend(panel);
  let open = false;
  let painted = -1e9;
  let last: View | null = null;
  const tool = world.addTool("Minimap", "q", ICON, () => toggle());

  const parse = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const sea = parse(OCEAN_DEEP);
  const wild = parse(CIV_COLORS[0]![1]);

  function paintLand(view: View): void {
    const context = land.getContext("2d");
    if (!context) return;
    const image = context.createImageData(MINI_W, MINI_H);
    const colors = new Map<number, number[]>();
    for (let y = 0; y < MINI_H; y++) {
      for (let x = 0; x < MINI_W; x++) {
        const at = miniToCells(x + 0.5, y + 0.5, info.width, info.height);
        const region = world.cells.cellRegion[Math.floor(at.y) * info.width + Math.floor(at.x)] ?? 0;
        let rgb = sea;
        if (region !== 0) {
          const owner = view.lands.owner[region] ?? 0;
          if (owner === 0) rgb = wild;
          else {
            let c = colors.get(owner);
            if (!c) colors.set(owner, (c = parse((CIV_COLORS[view.moment.civs.get(owner)?.color ?? 0] ?? CIV_COLORS[0]!)[0])));
            rgb = c;
          }
        }
        image.data.set([rgb[0]!, rgb[1]!, rgb[2]!, 255], (y * MINI_W + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
    painted = performance.now();
  }

  function paintBox(): void {
    const context = box.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, MINI_W, MINI_H);
    context.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--text-primary").trim() || "#fff";
    context.lineWidth = 1.5;
    for (const r of viewBoxes(world.map.camera.bounds, info.width, info.height)) context.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }

  // The view can move while the years stand still, so the box follows the camera on its own.
  let seen = "";
  function follow(): void {
    if (!open) return;
    const { center, zoom } = world.map.camera;
    const now = `${center.x.toFixed(1)},${center.y.toFixed(1)},${zoom}`;
    if (now !== seen) {
      seen = now;
      paintBox();
    }
    requestAnimationFrame(follow);
  }

  function toggle(): void {
    open = !open;
    panel.hidden = !open;
    tool.setAttribute("aria-pressed", String(open));
    if (open && last) paintLand(last);
    if (open) {
      seen = "";
      follow();
    }
  }

  panel.addEventListener("click", (event) => {
    const rect = box.getBoundingClientRect();
    const at = miniToCells(((event.clientX - rect.left) / rect.width) * MINI_W, ((event.clientY - rect.top) / rect.height) * MINI_H, info.width, info.height);
    world.map.camera.lookAt(at);
    world.map.changed();
    paintBox();
  });

  return {
    draw(view: View): void {
      last = view;
      if (!open) return;
      panel.hidden = world.map.onGlobe;
      if (performance.now() - painted > REPAINT_MS) paintLand(view);
      paintBox();
    },
    key(key: string): boolean {
      if (key !== "q") return false;
      toggle();
      return true;
    },
  };
}
