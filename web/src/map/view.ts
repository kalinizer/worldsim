import { Application, BufferImageSource, Container, Sprite, Text, Texture, type TextStyleOptions } from "pixi.js";
import type { Civ, HistoryEvent, MapLabel, RegionInfo, Settlement, WorldInfo } from "../contract";
import { MARKERS, ageGroup, settlementGrid, variantOf, withFlag } from "../sprites/grids";
import { paintSprite } from "../sprites/paint";
import type { Moment } from "../store";
import { Camera, type Point } from "./camera";
import { fitBoxes, overlap, turnedBox, type Box } from "./labels";
import { CIV_COLORS, COAST_FOAM, EVENT_COLORS, LABEL_INK, OCEAN_DEEP } from "./palette";
import { PoliticalLayer } from "./political";
import { paintTerrain, type TerrainLayers } from "./terrain";

/** "political", "terrain", or one that a feature added. */
export type MapMode = string;

/** Where a feature can draw, from bottom to top. All are measured in cells.
 * land: right over the terrain. ground: under the towns. air: over the towns. sky: over everything but text. */
export type LayerName = "land" | "ground" | "air" | "sky";

export interface MapEvents {
  /** The pointer rests on a settlement, or on nothing. Position in page pixels. */
  hover(settlement: Settlement | null, at: Point): void;
  /** A click on the land or a settlement of a civ, or 0 for none. */
  pick(civ: number, settlement: Settlement | null): void;
}

interface RealmLabel {
  text: Text;
  /** Where the name sits now. */
  region: number;
  /** The middle of the realm, in cells. */
  middle: Point;
  land: number[];
}

interface Town {
  sprite: Sprite;
  look: string;
  text: Text;
  settlement: Settlement;
  capital: boolean;
}

const MARKER_MS = 4_000;
const MOST_MARKERS = 5;
/** Page pixels the pointer may move during a click. More than that is a drag. */
const CLICK_SLOP = 5;
/** How far a realm name may move from the middle of the realm to avoid towns, in cells. */
const LABEL_REACH = 60;
/** A realm name stays put unless another place is better by this many cells. */
const LABEL_SLACK = 12;

/** Draws the map and handles panning and zooming. Redraws only when something changed. */
export class MapView {
  readonly camera: Camera;
  readonly #app: Application;
  readonly #events: MapEvents;
  readonly #regions: RegionInfo[];
  readonly #cellRegion: Uint16Array;
  readonly #political: PoliticalLayer;
  readonly #tint: Sprite;
  /** Everything measured in cells. Scaled by the zoom level. */
  readonly #world = new Container();
  readonly #townLayer = new Container({ sortableChildren: true });
  readonly #markerLayer = new Container();
  readonly #layers: Record<LayerName, Container> = {
    land: new Container(),
    ground: new Container(),
    air: new Container(),
    sky: new Container(),
  };
  readonly #modeListeners: ((mode: MapMode) => void)[] = [];
  readonly #animations = new Set<(now: number) => boolean>();
  /** Text, measured in screen pixels so it stays the same size at every zoom. */
  readonly #text = new Container();
  readonly #places: { text: Text; at: Point; sea: boolean }[] = [];
  readonly #realms = new Map<number, RealmLabel>();
  readonly #towns = new Map<number, Town>();
  readonly #looks = new Map<string, Texture>();
  readonly #markers: Sprite[] = [];
  #mode: MapMode = "political";
  #scale = 1;
  #redraw = 0;
  #labelsMoved = true;

  static async create(
    parent: HTMLElement,
    layers: TerrainLayers & { cellRegion: Uint16Array },
    world: WorldInfo,
    events: MapEvents,
  ): Promise<MapView> {
    const app = new Application();
    await app.init({ background: OCEAN_DEEP, antialias: false, autoStart: false, resolution: 1, preference: "webgl" });
    app.canvas.id = "map";
    app.canvas.setAttribute("role", "img");
    app.canvas.setAttribute("aria-label", "World map");
    parent.prepend(app.canvas);
    return new MapView(app, layers, world, events);
  }

  private constructor(
    app: Application,
    layers: TerrainLayers & { cellRegion: Uint16Array },
    world: WorldInfo,
    events: MapEvents,
  ) {
    this.#app = app;
    this.#events = events;
    this.#regions = world.regions;
    this.#cellRegion = layers.cellRegion;
    this.camera = new Camera(world.width, world.height);
    this.#political = new PoliticalLayer(world.width, layers.biome, layers.cellRegion, world.regionCount);
    const terrain = new Uint8Array(paintTerrain(layers).buffer);
    this.#tint = new Sprite(pixelTexture(this.#political.pixels, world.width, world.height, true));
    this.#world.addChild(
      new Sprite(pixelTexture(terrain, world.width, world.height)),
      this.#layers.land,
      this.#tint,
      this.#layers.ground,
      this.#townLayer,
      this.#layers.air,
      this.#layers.sky,
      this.#markerLayer,
    );
    app.stage.addChild(this.#world, this.#text);
    for (const label of world.labels) this.#addPlace(label);
    this.#listen();
    this.resize();
    this.camera.reset();
  }

  // ---- What the simulation changed ----

  /** `store` may also be a moment in the past. */
  update(store: Moment, owner: Uint16Array): void {
    const touched = this.#political.update(owner, store.civs);
    if (touched.size > 0) {
      this.#tint.texture.source.update();
      for (const id of touched) this.#placeRealm(id, store.civs.get(id));
    }
    for (const [id, town] of this.#towns) {
      if (!store.standing.has(id)) this.#removeTown(id, town);
    }
    for (const settlement of store.standing.values()) this.#syncTown(settlement, store);
    if (this.#labelsMoved || touched.size > 0) this.changed();
  }

  select(civ: number): void {
    if (!this.#political.select(civ)) return;
    this.#tint.texture.source.update();
    this.changed();
  }

  // ---- For features ----

  get mode(): MapMode {
    return this.#mode;
  }

  /** Screen pixels per CSS pixel. */
  get scale(): number {
    return this.#scale;
  }

  layer(name: LayerName): Container {
    return this.#layers[name];
  }

  onMode(listener: (mode: MapMode) => void): void {
    this.#modeListeners.push(listener);
    listener(this.#mode);
  }

  /** Calls `step` before every frame until it returns false. Return false whenever nothing moves,
   * so a quiet map costs nothing. Starting one that already runs does nothing. */
  animate(step: (now: number) => boolean): void {
    this.#animations.add(step);
    this.changed();
  }

  /** Turns a spot on the map into page pixels. */
  toPage(x: number, y: number): Point {
    const { zoom, offset } = this.camera;
    return { x: (x * zoom + offset.x) / this.#scale, y: (y * zoom + offset.y) / this.#scale };
  }

  /** Moves the map so this spot is in the middle. Keeps the zoom. */
  centerOn(x: number, y: number): void {
    this.camera.lookAt({ x, y });
    this.#labelsMoved = true;
    this.changed();
  }

  setMode(mode: MapMode): void {
    this.#mode = mode;
    for (const listener of this.#modeListeners) listener(mode);
    this.#tint.visible = mode === "political";
    this.#labelsMoved = true;
    this.changed();
  }

  /** Marks where something happened for a few seconds. */
  mark(event: HistoryEvent): void {
    const spot = this.#regions[event.region - 1];
    if (!spot) return;
    const shape = event.type === 0 ? "battle" : event.type === 4 ? "ruin" : "callout";
    const color = EVENT_COLORS[event.type] ?? EVENT_COLORS[4];
    const marker = new Sprite({
      texture: this.#look(`marker-${shape}-${event.type}`, MARKERS[shape], color, color),
      anchor: { x: 0.5, y: 1 },
    });
    marker.position.set(spot.x, spot.y - 18);
    this.#markerLayer.addChild(marker);
    this.#markers.push(marker);
    const remove = () => {
      const index = this.#markers.indexOf(marker);
      if (index < 0) return;
      this.#markers.splice(index, 1);
      marker.destroy();
      this.changed();
    };
    setTimeout(remove, MARKER_MS);
    if (this.#markers.length > MOST_MARKERS) this.#markers.shift()?.destroy();
    this.changed();
  }

  /** Centers the map on a region. Panels covering the sides are taken into account. */
  jumpTo(region: number, covered: { left: number; right: number }): void {
    const spot = this.#regions[region - 1];
    if (!spot) return;
    while (this.camera.zoom < 2) this.camera.step(1);
    const shift = ((covered.right - covered.left) / 2) * this.#scale;
    this.camera.lookAt({ x: spot.x + shift / this.camera.zoom, y: spot.y });
    this.#labelsMoved = true;
    this.changed();
  }

  // ---- View ----

  resize(): void {
    this.#scale = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(window.innerWidth * this.#scale));
    const height = Math.max(1, Math.round(window.innerHeight * this.#scale));
    this.#app.renderer.resize(width, height);
    this.camera.resize(width, height);
    for (const text of this.#text.children) text.scale.set(this.#scale);
    this.#labelsMoved = true;
    this.changed();
  }

  zoomBy(direction: 1 | -1, anchor?: Point): void {
    if (!this.camera.step(direction, anchor)) return;
    this.#labelsMoved = true;
    this.changed();
  }

  recenter(): void {
    this.camera.reset();
    this.#labelsMoved = true;
    this.changed();
  }

  /** Asks for one redraw before the next frame. */
  changed(): void {
    this.#redraw ||= requestAnimationFrame(() => {
      this.#redraw = 0;
      this.#draw();
    });
  }

  #draw(): void {
    const { zoom, offset } = this.camera;
    this.#world.position.set(offset.x, offset.y);
    this.#world.scale.set(zoom);
    this.#text.position.set(offset.x, offset.y);
    if (this.#labelsMoved) this.#arrangeLabels();
    const now = performance.now();
    for (const step of this.#animations) if (!step(now)) this.#animations.delete(step);
    this.#app.render();
    if (this.#animations.size > 0) this.changed();
    this.#app.canvas.dataset.zoom = String(zoom);
  }

  // ---- Names ----

  /** Places every name for the current zoom and hides those that would overlap a more important one. */
  #arrangeLabels(): void {
    this.#labelsMoved = false;
    const zoom = this.camera.zoom;
    const items: { text: Text; box: Box }[] = [];

    const sprites = [...this.#towns.values()].map((town) => {
      const { x, y } = town.settlement;
      const height = town.capital ? 24 : 12;
      return { town, box: { x: (x - 8) * zoom, y: (y + 1 - height) * zoom, width: 16 * zoom, height: height * zoom } };
    });
    const names: Box[] = [];
    const realms = [...this.#realms.entries()].sort(([a, one], [b, two]) => two.land.length - one.land.length || a - b);
    for (const [, label] of realms) {
      const { text } = label;
      text.visible = false;
      if (this.#mode === "terrain") continue;
      const box = this.#findRoom(label, [...names, ...sprites.map((sprite) => sprite.box)]);
      text.position.set(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
      names.push(box);
      items.push({ text, box });
    }
    // A town under a realm name is left out, unless it is a capital.
    for (const { town, box } of sprites) {
      town.sprite.visible = town.capital || !names.some((name) => overlap(name, box) > 0);
    }

    const towns = [...this.#towns.values()].sort(
      (a, b) =>
        Number(b.capital) - Number(a.capital) ||
        b.settlement.size - a.settlement.size ||
        a.settlement.foundedYear - b.settlement.foundedYear ||
        a.settlement.id - b.settlement.id,
    );
    for (const { text, settlement, capital, sprite } of towns) {
      text.visible = false;
      if (!sprite.visible) continue;
      // Far out, only capitals are worth a name.
      if (zoom === 1 && !capital) continue;
      const [x, y] = [settlement.x * zoom, (settlement.y + 1) * zoom + 2 * this.#scale];
      text.position.set(x, y);
      items.push({ text, box: { x: x - text.width / 2, y, width: text.width, height: text.height } });
    }

    for (const { text, at, sea } of this.#places) {
      const [x, y] = [Math.round(at.x * zoom), Math.round(at.y * zoom)];
      text.position.set(x, y);
      text.visible = sea;
      if (sea) continue;
      const box = turnedBox(x, y, text.width / 1.2, text.height / 1.4, 0);
      if (!sprites.some((sprite) => sprite.town.sprite.visible && overlap(sprite.box, box) > 0)) items.push({ text, box });
    }

    const fits = fitBoxes(items.map((item) => item.box));
    items.forEach((item, index) => (item.text.visible = fits[index]!));
  }

  /** Finds the spot near the middle of a realm where its name covers the least. */
  #findRoom(label: RealmLabel, taken: readonly Box[]): Box {
    const zoom = this.camera.zoom;
    const { width, height } = label.text;
    let best: { cost: number; region: number; box: Box } | null = null;
    for (const region of label.land) {
      const spot = this.#regions[region - 1]!;
      const away = Math.hypot(spot.x - label.middle.x, spot.y - label.middle.y);
      if (away > LABEL_REACH && best) continue;
      const box = turnedBox(spot.x * zoom, spot.y * zoom, width, height, 0);
      const covered = taken.reduce((sum, other) => sum + overlap(box, other), 0) / (width * height);
      const cost = away + covered * 150 - (region === label.region ? LABEL_SLACK : 0);
      if (!best || cost < best.cost) best = { cost, region, box };
    }
    label.region = best?.region ?? label.region;
    return best?.box ?? { x: 0, y: 0, width, height };
  }

  #addText(text: string, style: TextStyleOptions): Text {
    const label = new Text({ text, resolution: Math.max(2, window.devicePixelRatio || 1), style });
    label.scale.set(this.#scale);
    this.#text.addChild(label);
    return label;
  }

  #addPlace({ text, kind, x, y, angle }: MapLabel): void {
    const sea = kind === "sea";
    const label = this.#addText(text, {
      fontFamily: "EB Garamond",
      fontStyle: "italic",
      fontSize: sea ? 20 : 17,
      letterSpacing: sea ? 3 : 1,
      fill: sea ? COAST_FOAM : LABEL_INK,
    });
    label.anchor.set(0.5);
    label.angle = angle;
    label.alpha = 0.85;
    this.#places.push({ text: label, at: { x, y }, sea });
  }

  #placeRealm(id: number, civ: Civ | undefined): void {
    this.#labelsMoved = true;
    const land = this.#political.regionsOf(id);
    const known = this.#realms.get(id);
    if (!civ || land.length === 0) {
      known?.text.destroy();
      this.#realms.delete(id);
      return;
    }
    let [x, y, total] = [0, 0, 0];
    for (const region of land) {
      const spot = this.#regions[region - 1]!;
      const size = this.#political.sizeOf(region);
      x += spot.x * size;
      y += spot.y * size;
      total += size;
    }
    const middle = { x: x / total, y: y / total };
    if (known) {
      known.middle = middle;
      known.land = land;
      return;
    }
    const text = this.#addText(civ.name.toUpperCase(), {
      fontFamily: "EB Garamond",
      fontWeight: "600",
      fontSize: 20,
      letterSpacing: 4.4,
      fill: LABEL_INK,
    });
    text.anchor.set(0.5);
    this.#realms.set(id, { text, region: 0, middle, land });
  }

  // ---- Settlements ----

  #syncTown(settlement: Settlement, store: Moment): void {
    const color = store.civs.get(settlement.civ)?.color ?? 0;
    const capital = store.isCapital(settlement);
    const age = ageGroup(store.civs.get(settlement.civ)?.age ?? 0);
    const variant = variantOf(settlement.id);
    // Everything the sprite depends on, so it is repainted only when one of these changes.
    const look = `${settlement.size}-${age}-${variant}-${color}-${capital}`;
    let town = this.#towns.get(settlement.id);
    if (!town) {
      const sprite = new Sprite({ anchor: { x: 0.5, y: 1 } });
      this.#townLayer.addChild(sprite);
      const text = this.#addText(settlement.name, {
        fontFamily: "EB Garamond",
        fontWeight: "500",
        fontSize: 14,
        letterSpacing: 0.3,
        fill: LABEL_INK,
      });
      text.anchor.set(0.5, 0);
      town = { sprite, look: "", text, settlement: { ...settlement, x: -1 }, capital };
      this.#towns.set(settlement.id, town);
    }
    const before = town.settlement;
    if (town.look !== look) {
      const grid = settlementGrid(settlement.size, age + 3, variant);
      const [main, dark] = CIV_COLORS[color] ?? CIV_COLORS[0];
      town.sprite.texture = this.#look(`town-${look}`, capital ? withFlag(grid) : grid, main, dark);
      town.look = look;
      town.capital = capital;
      this.#labelsMoved = true;
    }
    if (before.x !== settlement.x || before.y !== settlement.y) {
      town.sprite.position.set(settlement.x, settlement.y + 1);
      town.sprite.zIndex = settlement.y;
      this.#labelsMoved = true;
    }
    if (before.name !== settlement.name) {
      town.text.text = settlement.name;
      this.#labelsMoved = true;
    }
    town.settlement = settlement;
  }

  #removeTown(id: number, town: Town): void {
    town.sprite.destroy();
    town.text.destroy();
    this.#towns.delete(id);
    this.#labelsMoved = true;
  }

  /** Each sprite is painted once per color and then shared. */
  #look(key: string, grid: readonly string[], color: string, dark: string): Texture {
    let texture = this.#looks.get(key);
    if (!texture) {
      texture = pixelTexture(paintSprite(grid, color, dark), grid[0]!.length, grid.length);
      this.#looks.set(key, texture);
    }
    return texture;
  }

  // ---- Mouse ----

  /** Turns a mouse event into device pixels. */
  #at(event: MouseEvent): Point {
    return { x: event.clientX * this.#scale, y: event.clientY * this.#scale };
  }

  #townAt(point: Point): Settlement | null {
    const { x, y } = this.camera.toMap(point);
    let best: { away: number; settlement: Settlement } | null = null;
    for (const { settlement, sprite } of this.#towns.values()) {
      if (!sprite.visible) continue;
      const [dx, dy] = [Math.abs(settlement.x - x), settlement.y - 7 - y];
      if (dx > 9 || Math.abs(dy) > 9) continue;
      const away = Math.hypot(dx, dy);
      if (!best || away < best.away) best = { away, settlement };
    }
    return best?.settlement ?? null;
  }

  #civAt(point: Point): number {
    const town = this.#townAt(point);
    if (town) return town.civ;
    const { x, y } = this.camera.toMap(point);
    const { width, height } = this.camera.map;
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    return this.#political.ownerOf(this.#cellRegion[Math.floor(y) * width + Math.floor(x)]!);
  }

  #listen(): void {
    const canvas = this.#app.canvas;
    let held: Point | null = null;
    let pressed: Point | null = null;
    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      held = this.#at(event);
      pressed = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      const now = this.#at(event);
      const page = { x: event.clientX, y: event.clientY };
      if (!held) {
        const town = this.#townAt(now);
        canvas.classList.toggle("pointing", town !== null);
        this.#events.hover(town, page);
        return;
      }
      if (pressed && Math.hypot(page.x - pressed.x, page.y - pressed.y) < CLICK_SLOP) return;
      pressed = null;
      canvas.classList.add("dragging");
      this.#events.hover(null, page);
      this.camera.pan(now.x - held.x, now.y - held.y);
      held = now;
      this.changed();
    });
    canvas.addEventListener("pointerup", (event) => {
      if (!pressed) return;
      const at = this.#at(event);
      this.#events.pick(this.#civAt(at), this.#townAt(at));
    });
    for (const type of ["pointerup", "pointercancel"] as const) {
      canvas.addEventListener(type, () => {
        held = pressed = null;
        canvas.classList.remove("dragging");
      });
    }
    canvas.addEventListener("pointerleave", () => this.#events.hover(null, { x: 0, y: 0 }));

    // Trackpads send many small steps, so they are added up to one zoom level at a time.
    let rolled = 0;
    let lastRoll = 0;
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        if (event.timeStamp - lastRoll > 250) rolled = 0;
        lastRoll = event.timeStamp;
        rolled += event.deltaMode === 0 ? event.deltaY : event.deltaY * 40;
        if (Math.abs(rolled) >= 80) {
          this.#events.hover(null, { x: 0, y: 0 });
          this.zoomBy(rolled < 0 ? 1 : -1, this.#at(event));
          rolled = 0;
        }
      },
      { passive: false },
    );
    window.addEventListener("resize", () => this.resize());
  }
}

/** A texture whose pixels are never smoothed. */
export function pixelTexture(pixels: Uint8Array<ArrayBuffer>, width: number, height: number, premultiplied = false): Texture {
  const source = new BufferImageSource({
    resource: pixels,
    width,
    height,
    format: "rgba8unorm",
    alphaMode: premultiplied ? "premultiplied-alpha" : "no-premultiply-alpha",
    scaleMode: "nearest",
  });
  return new Texture({ source });
}
