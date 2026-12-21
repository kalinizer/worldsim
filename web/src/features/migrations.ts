import { Container, Sprite, Texture } from "pixi.js";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS, NEUTRAL } from "../map/palette";
import { STREAM_DOTS, dotAt, recentStreams, regionIndex, streamAlpha, type Stream } from "./migrations-logic";

/** 0729: a migration shows as a stream of small dots walking from the old land to the new, for a few years. */
export function setUp(world: World): Feature {
  const { map, store, info } = world;
  const layer = new Container();
  layer.label = "Migrations";
  map.layer("ground").addChild(layer);
  const index = regionIndex(info.regions);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let streams: { stream: Stream; dots: Sprite[] }[] = [];
  let key = "";
  let shownYear = Number.NaN;

  const colorOf = (folk: string): string => {
    for (const f of store.folks.values()) if (f.name === folk) return CIV_COLORS[f.color]?.[0] ?? NEUTRAL;
    return NEUTRAL;
  };

  function move(now: number): boolean {
    const seconds = still.matches ? 0 : now / 1000;
    for (const { stream, dots } of streams) {
      const from = info.regions[stream.from - 1];
      const to = info.regions[stream.to - 1];
      if (!from || !to) continue;
      dots.forEach((dot, n) => {
        const spot = dotAt(from, to, n, seconds, info.width);
        dot.position.set(spot.x, spot.y);
      });
    }
    return streams.length > 0 && !still.matches && layer.visible;
  }

  function show(view: View): void {
    layer.visible = map.mode === "political" || map.mode === "terrain";
    if (view.year === shownYear) return;
    shownYear = view.year;
    const found = recentStreams(store.events, view.year, index).slice(0, 8);
    const next = found.map((s) => `${s.id}:${view.year - s.year}`).join(",");
    if (next === key) return;
    key = next;
    layer.removeChildren().forEach((child) => child.destroy());
    streams = found.map((stream) => {
      const tint = colorOf(stream.folk);
      const alpha = streamAlpha(view.year - stream.year);
      const dots = Array.from({ length: STREAM_DOTS }, () => {
        const dot = new Sprite(Texture.WHITE);
        dot.anchor.set(0.5);
        dot.width = dot.height = 0.9;
        dot.tint = tint;
        dot.alpha = alpha;
        layer.addChild(dot);
        return dot;
      });
      return { stream, dots };
    });
    move(performance.now());
    map.animate(move);
  }

  map.onMode(() => {
    shownYear = Number.NaN;
  });
  return {
    frame(_changes, view) {
      show(view);
    },
    draw(view) {
      show(view);
    },
  };
}
