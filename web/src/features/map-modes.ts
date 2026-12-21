import { Sprite } from "pixi.js";
import type { Feature, View, World } from "../feature";
import type { Army } from "../contract";
import { pixelTexture } from "../map/view";
import { FIRST_LAND_BIOME } from "../map/palette";
import { dot, make } from "../ui/dom";
import { FLOW_YEARS, fertilitySteps, fillPaint, flowSteps, rivalsOf, legendFor, MODE_LABEL, MODES, type Legend, type ModeName, type Sources } from "./map-modes-data";
import { recentStreams, regionIndex } from "./migrations-logic";
import { makePaint, RegionPainter } from "./map-modes-paint";
import { paintPlates } from "./plates-paint";
import "./map-modes.css";

const LEGEND_MS = 250;
const NARROW = 760;

/** Religion, peoples, wealth and development as map modes, with a legend. */
export function setUp(world: World): Feature {
  const { width, height, regionCount } = world.info;
  const land = Uint8Array.from(world.cells.biome, (kind) => (kind >= FIRST_LAND_BIOME ? 1 : 0));
  const painter = new RegionPainter(width, land, world.cells.cellRegion, regionCount);
  const paint = makePaint(regionCount);
  // The land's fertility never changes, so its steps are worked out once.
  const fertility = fertilitySteps(world.info.regions, regionCount);
  const sprite = new Sprite(pixelTexture(painter.pixels, width, height, true));
  sprite.visible = false;
  // The plates never change, so they are painted once, when someone first asks.
  let plates: Sprite | null = null;
  const showPlates = (on: boolean) => {
    if (on && !plates) {
      plates = new Sprite(pixelTexture(paintPlates(width, height, world.cells.plate, world.info.plates), width, height, true));
      world.map.layer("land").addChild(plates);
    }
    if (plates) plates.visible = on;
  };
  world.map.layer("land").addChild(sprite);

  for (const name of MODES) world.addMode(name, MODE_LABEL[name]);
  const buttons = new Map(MODES.map((name) => [name, document.querySelector<HTMLButtonElement>(`#modes [data-mode="${name}"]`)!]));
  for (const button of buttons.values()) button.classList.add("mm-extra");

  // The narrow window gets one More button with a small menu.
  const more = make("button", { type: "button", class: "mm-more", "aria-haspopup": "true", "aria-expanded": "false" }, "More");
  const menu = make("div", { class: "panel mm-menu", role: "group", "aria-label": "More map modes", hidden: true });
  const items = new Map<ModeName, HTMLButtonElement>();
  for (const name of MODES) {
    const item = make("button", { type: "button", "data-extra": name, "aria-pressed": "false" }, MODE_LABEL[name]);
    item.addEventListener("click", () => {
      buttons.get(name)!.click();
      closeMenu();
    });
    items.set(name, item);
    menu.append(item);
  }
  document.querySelector("#modes")!.append(more);
  document.body.append(menu);
  function closeMenu(): void {
    menu.hidden = true;
    more.setAttribute("aria-expanded", "false");
  }
  more.addEventListener("click", () => {
    if (!menu.hidden) return closeMenu();
    const box = more.getBoundingClientRect();
    menu.style.right = `${Math.max(8, innerWidth - box.right)}px`;
    menu.style.bottom = `${innerHeight - box.top + 8}px`;
    menu.hidden = false;
    more.setAttribute("aria-expanded", "true");
  });
  document.addEventListener("click", (event) => {
    if (!menu.hidden && !menu.contains(event.target as Node) && !more.contains(event.target as Node)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) (closeMenu(), more.focus());
  });

  // Legend.
  const title = make("h3", {});
  const list = make("ul", { class: "mm-rows" });
  const note = make("p", { class: "mm-note" });
  const legend = make("section", { id: "mode-legend", class: "panel mm-legend", "aria-label": "Map legend", hidden: true }, title, list, note);
  document.body.append(legend);
  const shown: { key: string; shares: HTMLElement[] } = { key: "", shares: [] };

  let mode: ModeName | null = null;
  const places = regionIndex(world.info.regions);
  let armies: readonly Army[] = [];
  let rivals: ReadonlySet<number> = new Set();
  let last: View | null = null;
  let lastLegend = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const sources = (view: View): Sources => ({
    lands: view.lands, civs: view.moment.civs, faiths: world.store.faiths, folks: world.store.folks, year: view.moment.year,
    fertility,
    blocs: world.store.blocs,
    armies: view.live ? armies : [],
    rivals: view.live ? rivals : new Set(),
    flows: mode === "migration" ? flowSteps(recentStreams(world.store.events, view.moment.year, places, FLOW_YEARS)) : undefined,
  });

  function place(): void {
    const box = document.querySelector("#modes")!.getBoundingClientRect();
    const narrow = innerWidth <= NARROW;
    legend.style.right = narrow ? "" : `${Math.max(8, innerWidth - box.right)}px`;
    legend.style.bottom = narrow ? "" : `${innerHeight - box.top + 8}px`;
  }

  function show(model: Legend): void {
    const key = JSON.stringify([model.title, model.note, model.more?.count, model.rows.map((r) => [r.group, r.label, r.color, r.detail])]);
    if (key !== shown.key) {
      shown.key = key;
      title.textContent = model.title;
      note.textContent = model.note ?? "";
      note.hidden = model.note === null;
      shown.shares = [];
      const rows = model.rows.map((row) => {
        const share = make("span", { class: "mm-share" });
        shown.shares.push(share);
        const label = make("span", { class: "mm-name" }, row.label);
        const button = make("button", { type: "button", class: "mm-row", title: row.detail ?? row.label }, dot(row.color), label, share);
        if (row.detail) button.append(make("span", { class: "mm-detail" }, row.detail));
        const on = () => lift(row.group);
        button.addEventListener("pointerenter", on);
        button.addEventListener("focus", on);
        button.addEventListener("pointerleave", () => lift(0));
        button.addEventListener("blur", () => lift(0));
        return make("li", {}, button);
      });
      if (model.more) rows.push(make("li", { class: "mm-more-row" }, `${model.more.count} more`, make("span", { class: "mm-share" }, `${model.more.share}%`)));
      list.replaceChildren(...rows);
    }
    model.rows.forEach((row, i) => {
      const text = row.share === null ? "" : `${row.share}%`;
      if (shown.shares[i]!.textContent !== text) shown.shares[i]!.textContent = text;
    });
    if (model.more) {
      const share = list.querySelector(".mm-more-row .mm-share");
      if (share && share.textContent !== `${model.more.share}%`) share.textContent = `${model.more.share}%`;
    }
  }

  function lift(group: number): void {
    if (painter.highlight(group) > 0) refresh();
  }

  function refresh(): void {
    sprite.texture.source.update();
    world.map.changed();
  }

  function flushLegend(): void {
    timer = undefined;
    lastLegend = performance.now();
    if (mode && last) show(legendFor(mode, sources(last)));
    place();
  }

  function soon(): void {
    if (timer !== undefined) return;
    timer = setTimeout(flushLegend, Math.max(0, LEGEND_MS - (performance.now() - lastLegend)));
  }

  function render(view: View): void {
    if (!mode || mode === "plates") return;
    fillPaint(mode, sources(view), paint);
    if (painter.update(paint) > 0) refresh();
    soon();
  }

  world.map.onMode((next) => {
    mode = (MODES as readonly string[]).includes(next) ? (next as ModeName) : null;
    sprite.visible = mode !== null && mode !== "plates";
    showPlates(mode === "plates");
    legend.hidden = mode === null;
    if (mode === null) {
      clearTimeout(timer);
      timer = undefined;
    }
    more.setAttribute("aria-pressed", String(mode !== null));
    more.classList.toggle("mm-active", mode !== null);
    more.textContent = mode ? MODE_LABEL[mode] : "More";
    for (const [name, item] of items) item.setAttribute("aria-pressed", String(name === mode));
    if (mode && last) {
      render(last);
      if (timer !== undefined) clearTimeout(timer);
      flushLegend();
    }
  });
  addEventListener("resize", place);

  return {
    frame(changes) {
      if (changes?.armies) armies = changes.armies;
      if (changes) rivals = rivalsOf(changes.story.tensions);
    },
    draw(view) {
      last = view;
      render(view);
    },
  };
}
