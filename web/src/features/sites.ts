import { Container, Sprite, type Texture } from "pixi.js";
import { LAND, SITE, type Site } from "../contract";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import type { Prop } from "../map/deep/land";
import { SMOKE } from "../map/deep/towns";
import { across } from "../map/round";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { make, refill } from "../ui/dom";
import { formatYear } from "../year";
import { LOOKS, VOLCANO_FRAMES } from "./sites-art";
import { anchorOf, builtBy, chooseShown, isLine, isStanding, KIND_NAMES, lineGrid, lookOf, type Placed, straitsOf, worksBeingBuilt } from "./sites-logic";
import "./sites.css";

const ICON = "M3 15h12M4.5 15V8M9 15V8M13.5 15V8M3 8h12L9 3z";

/** Size of a sprite pixel in cells, and how many pixels thick, for solids that are not round. */
const SOLID: Readonly<Record<string, readonly [number, number]>> = {
  ruin0: [0.24, 9], ruin1: [0.24, 9], ruin2: [0.24, 9], dig: [0.22, 10], dam: [0.36, 3], arch: [0.3, 3], library: [0.36, 9], palace: [0.38, 9], gardens: [0.36, 0],
  cathedral: [0.38, 10], temple: [0.3, 9], obelisk: [0.3, 0], column: [0.3, 0], launchPad: [0.34, 0], colossus: [0.38, 5],
};

interface Entry {
  site: Site;
  sprite: Sprite;
  look: string;
  color: number;
  /** Where the picture's pixels are, for the mouse. */
  box: { x: number; y: number; w: number; h: number };
  cells: { x: number; y: number }[];
  ash: boolean;
}

/** Ruins, wonders, walls, canals, dams, volcanoes and craters on the map. */
export function setUp(world: World): Feature {
  const { map, store } = world;
  const root = new Container();
  /** Canals lie on the ground in 3D too. Everything else becomes a solid. */
  const water = new Container();
  map.layer("ground").addChild(water, root);
  map.addProps([root], solids);
  const textures = new Map<string, Texture>();
  const entries = new Map<number, Entry>();
  const anchors = new Map<number, { x: number; y: number }>();
  let view: View = { year: store.year, moment: store, lands: undefined as never, live: true };
  let shownKey = "";
  let shown = new Set<number>();
  let live = new Set<number>();

  const colorOf = (civ: number) => store.civs.get(civ)?.color ?? 0;
  const texture = (key: string, grid: readonly string[], color: number): Texture => {
    let found = textures.get(`${key}-${color}`);
    if (!found) {
      const [main, dark] = CIV_COLORS[color] ?? CIV_COLORS[0];
      found = pixelTexture(paintSprite(grid, main, dark), grid[0]!.length, grid.length);
      textures.set(`${key}-${color}`, found);
    }
    return found;
  };

  function ensure(site: Site): Entry | null {
    let entry = entries.get(site.id);
    const color = colorOf(site.civ);
    if (entry && entry.color === color) return entry;
    entry?.sprite.destroy();
    const sprite = new Sprite();
    sprite.visible = false;
    (site.kind === SITE.canal ? water : root).addChild(sprite);
    if (isLine(site.kind)) {
      const lines = lineGrid(site.kind, site.points);
      if (!lines) return null;
      sprite.texture = texture(`line${site.id}`, lines.grid, color);
      sprite.position.set(lines.left, lines.top);
      entry = { site, sprite, look: "line", color, box: { x: lines.left, y: lines.top, w: lines.grid[0]!.length, h: lines.grid.length }, cells: lines.cells, ash: false };
    } else {
      const look = lookOf(site);
      const grid = look ? LOOKS[look] : undefined;
      if (!look || !grid) return null;
      let at = anchors.get(site.id);
      if (!at) {
        const near = [...store.settlements.values()];
        const first = grid.findIndex((row) => /[^.]/.test(row));
        at = anchorOf(site, { w: grid[0]!.length, h: grid.length - first }, { biome: world.cells.biome }, near);
        anchors.set(site.id, at);
      }
      sprite.anchor.set(0.5, 1);
      sprite.position.set(at.x, at.y + 1);
      sprite.texture = texture(look, grid, color);
      const first = grid.findIndex((row) => /[^.]/.test(row));
      const [w, h] = [grid[0]!.length, grid.length];
      entry = { site, sprite, look, color, box: { x: at.x - w / 2, y: at.y + 1 - h + first, w, h: h - first }, cells: [], ash: false };
    }
    entries.set(site.id, entry);
    return entry;
  }

  function frameOf(entry: Entry, now: number): Texture {
    const grid = entry.ash ? VOLCANO_FRAMES[Math.floor(now / 220) % VOLCANO_FRAMES.length]! : LOOKS.volcano!;
    return texture(entry.ash ? `volcano${Math.floor(now / 220) % VOLCANO_FRAMES.length}` : "volcano", grid, entry.color);
  }

  function smoke(): boolean {
    let any = false;
    const now = performance.now();
    for (const entry of entries.values()) {
      if (entry.look !== "volcano" || !entry.sprite.visible) continue;
      entry.sprite.texture = frameOf(entry, now);
      any ||= entry.ash;
    }
    return any;
  }

  function refresh(next: View): void {
    view = next;
    const zoom = map.camera.zoom;
    const standing = [...store.sites.values()].filter((site) => isStanding(site, next.year));
    const ids = standing.map((site) => site.id);
    const ashy = standing.filter((site) => site.kind === SITE.volcano && ((next.lands?.state[site.region] ?? 0) & LAND.ash) !== 0);
    const key = `${zoom}|${ids.join(",")}|${ashy.map((site) => site.id).join(",")}|${standing.map((site) => colorOf(site.civ)).join("")}`;
    if (key === shownKey) return;
    shownKey = key;
    const placed: Placed[] = [];
    live = new Set();
    for (const site of standing) {
      const entry = ensure(site);
      if (!entry) continue;
      live.add(site.id);
      entry.ash = ashy.includes(site);
      const spot = anchors.get(site.id) ?? { x: site.points[0] ?? site.x, y: site.points[1] ?? site.y };
      placed.push({ id: site.id, kind: site.kind, x: spot.x, y: spot.y });
    }
    shown = chooseShown(placed, zoom);
    for (const [id, entry] of entries) entry.sprite.visible = live.has(id) && shown.has(id);
    if (smoke()) map.animate(smoke);
    map.relabel();
  }

  /** A solid mountain needs more room than its sprite, so it steps aside for a town. */
  function besideTowns(x: number, y: number, id: number): { x: number; y: number } {
    for (const town of view.moment.standing.values()) {
      const [dx, dy] = [across(town.x, x, world.info.width), y - town.y];
      const away = Math.hypot(dx, dy);
      const room = town.size >= 5 ? 11.5 : 9;
      if (away >= room) continue;
      const angle = away > 1 ? Math.atan2(dy, dx) : id * 2.4;
      return { x: town.x + Math.cos(angle) * room, y: town.y + Math.sin(angle) * room };
    }
    return { x, y };
  }

  // Mountains and monuments are dark, so names keep off them.
  map.addIcons(() =>
    [...entries.values()]
      .filter((entry) => entry.sprite.visible && entry.cells.length === 0)
      .map(({ box }) => ({ x: box.x, y: box.y, width: box.w, height: box.h })),
  );

  function solids(): Prop[] {
    const props: Prop[] = [];
    const time = performance.now() / 1000;
    for (const id of live) {
      const { site, look, color, cells, ash } = entries.get(id)!;
      if (site.kind === SITE.canal) continue;
      if (site.kind === SITE.wall) {
        cells.forEach((cell, i) => {
          const [before, after] = [cells[Math.max(0, i - 2)]!, cells[Math.min(cells.length - 1, i + 2)]!];
          const turn = Math.atan2(after.y - before.y, after.x - before.x);
          props.push({ model: "wall", x: cell.x + 0.5, y: cell.y + 0.5, turn, color, size: 1.25, tall: 1.15 });
          if (i % 9 === 4) props.push({ model: "wallTower", x: cell.x + 0.5, y: cell.y + 0.5, turn, color, size: 1.5, tall: 1.5 });
        });
        continue;
      }
      const at = anchors.get(id);
      const grid = LOOKS[look];
      if (!at || !grid) continue;
      if (look === "volcano") {
        const spot = besideTowns(at.x + 0.5, at.y - 1, id);
        props.push({ model: "volcano", ...spot, color });
        for (let k = 0; ash && k < 6; k++) {
          const age = (time * 0.16 + k / 6) % 1;
          props.push({ model: "puff", x: spot.x + age * 3, y: spot.y, lift: 4.6 + age * 6, size: 1.5 + age * 4, turn: age * 3, color: SMOKE, seed: 0.9 * (1 - age) });
        }
        continue;
      }
      const [unit, thick] = SOLID[look] ?? [0.4, 0];
      props.push({ model: look, carve: { grid, unit, thick }, x: at.x + 0.5, y: at.y - 1, color, seed: (id * 0.37) % 1 });
    }
    return props;
  }

  // ---- Hover label ----

  const label = make("div", { class: "site-label", role: "tooltip", hidden: true });
  document.body.append(label);
  let timer = 0;
  let pending: Entry | null = null;

  function under(x: number, y: number): Entry | null {
    let best: { entry: Entry; away: number } | null = null;
    for (const entry of entries.values()) {
      if (!entry.sprite.visible) continue;
      const { box } = entry;
      let away: number;
      if (entry.cells.length > 0) {
        away = 3 + Math.min(...entry.cells.map((cell) => Math.hypot(across(cell.x, x, world.info.width), cell.y - y)));
        if (away > 5) continue;
      } else {
        const beside = across(box.x + box.w / 2, x, world.info.width);
        if (Math.abs(beside) > box.w / 2 + 1 || y < box.y - 1 || y > box.y + box.h + 1) continue;
        away = Math.hypot(beside, box.y + box.h / 2 - y);
      }
      if (!best || away < best.away) best = { entry, away };
    }
    return best?.entry ?? null;
  }

  function describe(site: Site): HTMLElement[] {
    const civ = store.civs.get(site.civ)?.name;
    const lines = [make("b", {}, site.name), make("span", {}, KIND_NAMES[site.kind] ?? "Site")];
    const how = builtBy(site, civ, formatYear);
    if (how) lines.push(make("span", {}, how));
    return lines;
  }

  function hide(): void {
    clearTimeout(timer);
    pending = null;
    label.hidden = true;
  }

  window.addEventListener("mousemove", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.closest("#map")) return hide();
    const at = map.toMap({ x: event.clientX * map.scale, y: event.clientY * map.scale });
    const hit = under(at.x, at.y);
    if (hit !== pending) {
      hide();
      pending = hit;
      if (hit) {
        timer = window.setTimeout(() => {
          refill(label, ...describe(hit.site));
          label.hidden = false;
          label.style.left = `${Math.min(event.clientX + 14, window.innerWidth - 290)}px`;
          label.style.top = `${Math.min(event.clientY + 14, window.innerHeight - 90)}px`;
        }, 333);
      }
    }
  });
  window.addEventListener("mouseout", (event) => {
    if (!event.relatedTarget) hide();
  });

  // ---- The list ----

  const { panel, body } = world.panels.make("sites-panel", "Wonders and ruins");
  const straits = straitsOf(world.info.labels, world.info.regions);
  const toggle = () => (open ? world.panels.close() : show());
  const tool = world.addTool("Wonders and ruins", "d", ICON, toggle);
  let open = false;
  let listKey = "-";

  function show(): void {
    open = true;
    tool.setAttribute("aria-pressed", "true");
    listKey = "-";
    renderList();
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
  }

  function renderList(): void {
    const standing = [...store.sites.values()]
      .filter((site) => (site.kind === SITE.wonder || site.kind === SITE.ruin) && isStanding(site, view.year))
      .sort((a, b) => b.builtYear - a.builtYear || b.id - a.id);
    const works = view.live ? worksBeingBuilt(store.projects, view.year) : [];
    const holders = straits.map((strait) => view.lands?.owner[strait.region] ?? 0);
    const key = `${standing.map((site) => site.id).join(",")}|${works.map((w) => `${w.name}:${Math.round(w.done * 10)}`).join(",")}|${holders.join(",")}`;
    if (key === listKey) return;
    listKey = key;
    const group = (title: string, kind: number) => {
      const own = standing.filter((site) => site.kind === kind);
      const list = make("ul", {});
      for (const site of own) {
        const button = make("button", { type: "button" }, make("span", {}, site.name), make("small", {}, formatYear(site.builtYear)));
        button.addEventListener("click", () => world.jumpTo(site.region));
        list.append(make("li", {}, button));
      }
      return [make("h3", {}, `${title} (${own.length})`), own.length ? list : make("p", {}, "None yet.")];
    };
    const building = make("ul", { class: "sites-works" });
    for (const work of works) {
      const bar = make("span", { class: "sites-bar", "aria-hidden": "true" }, make("span", { style: `width: ${Math.round(work.done * 100)}%` }));
      const button = make("button", { type: "button", class: work.soon ? "soon" : "" }, make("span", {}, work.name), make("small", {}, `due ${formatYear(work.due)}`), bar);
      button.title = `${Math.round(work.done * 100)}% done`;
      button.addEventListener("click", () => world.jumpTo(work.region));
      building.append(make("li", {}, button));
    }
    const soon = works.filter((w) => w.soon).length;
    const worksPart = works.length ? [make("h3", {}, `Being built (${works.length}${soon ? `, ${soon} due this decade` : ""})`), building] : [];
    const straitList = make("ul", {});
    straits.forEach((strait, at) => {
      const holder = holders[at] ? view.moment.civs.get(holders[at]!)?.name : undefined;
      const button = make("button", { type: "button" }, make("span", {}, strait.name), make("small", {}, holder ? `held by ${holder}` : "no realm on its shore"));
      button.addEventListener("click", () => world.map.camera.lookAt({ x: strait.x, y: strait.y }));
      straitList.append(make("li", {}, button));
    });
    const straitPart = straits.length ? [make("h3", {}, `Straits (${straits.length})`), straitList] : [];
    refill(body, make("div", { class: "sites-list" }, ...worksPart, ...group("Wonders", SITE.wonder), ...group("Ruins", SITE.ruin), ...straitPart));
  }

  return {
    frame(_changes, now) {
      view = now;
      refresh(now);
      if (open) renderList();
    },
    draw(now) {
      refresh(now);
    },
    key(pressed) {
      if (pressed !== "d") return false;
      toggle();
      return true;
    },
  };
}
