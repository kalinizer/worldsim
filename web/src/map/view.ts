import { Application, BufferImageSource, Container, Matrix, RenderTexture, Sprite, Text, Texture, type TextStyleOptions, type WebGLRenderer } from "pixi.js";
import { AGE, type Civ, type HistoryEvent, type Lands, type MapLabel, type RegionInfo, type Settlement, type WorldInfo } from "../contract";
import { MARKERS, ageGroup, settlementGrid, variantOf, withFlag } from "../sprites/grids";
import { townSprite } from "../sprites/draw";
import { paintSprite } from "../sprites/paint";
import type { Moment } from "../store";
import { BuilderBook, type Kin } from "./builders";
import { Camera, type Point } from "./camera";
import { DeepLand, type Prop, type Way } from "./deep/land";
import { SHADE } from "./deep/palette-pairs";
import { Globe } from "./globe";
import { fitBoxes, overlap, turnedBox, type Box } from "./labels";
import { CIV_COLORS, COAST_FOAM, EVENT_COLORS, LABEL_INK, OCEAN_DEEP, PAPER } from "./palette";
import { across } from "./round";
import { SUMMER, type Season } from "./season";
import { PoliticalLayer, fadeFor } from "./political";
import { paintTerrain, type TerrainLayers } from "./terrain";

/** "political", "terrain", or one that a feature added. */
export type MapMode = string;

/** Where a feature can draw, from bottom to top. All are measured in cells.
 * land: right over the terrain. ground: under the towns. air: over the towns. sky: over everything but text. */
export type LayerName = "land" | "ground" | "air" | "sky";

export interface MapEvents {
  /** The pointer rests on a settlement, or on nothing. Position in page pixels. */
  /** `region` is the land under the pointer when no settlement is, or 0. */
  hover(settlement: Settlement | null, at: Point, region?: number): void;
  /** A click on the land or a settlement of a civ, or 0 for none. Region 0 is water. */
  pick(civ: number, settlement: Settlement | null, region: number): void;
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

/** Most painted looks kept. Unique town looks (a civ color, age and folk style per settlement) would
 * otherwise pile up forever as settlements change. */
const MOST_LOOKS = 256;

/** A small least-recently-used cache. Entries nobody holds are let go, oldest first, when it is full. */
class LruCache<V> {
  readonly #cap: number;
  /** Insertion order doubles as recency order: Map visits the oldest key first. */
  readonly #entries = new Map<string, V>();

  constructor(cap: number) {
    this.#cap = Math.max(1, cap);
  }

  get size(): number {
    return this.#entries.size;
  }

  /** The cached value, marked as just used. */
  get(key: string): V | undefined {
    const value = this.#entries.get(key);
    if (value === undefined) return undefined;
    // Moving the key to the end marks it as the most recently used.
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }

  /** Stores `value`. Returns how many entries beyond the cap the cache holds, in recency order,
   * which the caller decides whether to let go of. */
  set(key: string, value: V): { excess: number } {
    if (this.#entries.has(key)) this.#entries.delete(key);
    this.#entries.set(key, value);
    return { excess: Math.max(0, this.#entries.size - this.#cap) };
  }

  /** The least recently used entry, without removing it. */
  oldest(): { key: string; value: V } | null {
    const first = this.#entries.entries().next().value;
    return first ? { key: first[0], value: first[1] } : null;
  }

  /** Drops the least recently used entry, handing it back so the caller can let it go. */
  dropOldest(): { key: string; value: V } | null {
    const oldest = this.oldest();
    if (oldest) this.#entries.delete(oldest.key);
    return oldest;
  }

  /** True when `key` is still held. */
  has(key: string): boolean {
    return this.#entries.has(key);
  }
}

/** Pause between two pictures of a quiet 3D view, for waves and smoke. */
const WAVE_MS = 90;
/** A machine that needs longer than this for a frame gets longer pauses between the waves. */
const SLOW_MS = 45;
const MARKER_MS = 4_000;
const MOST_MARKERS = 5;
/** Page pixels the pointer may move during a click. More than that is a drag. */
const CLICK_SLOP = 5;
/** How far a realm name may move from the middle of the realm to avoid towns, in cells. */
const LABEL_REACH = 60;
/** How far each settlement size spreads in 3D, in cells. */
const TOWN_REACH = [1.6, 2.6, 4, 4.8, 5, 6, 6.6, 7] as const;
/** How far names and towns may reach over the edge of the map, in page pixels. */
const NAME_REACH = 260;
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
  /** Who builds how. */
  readonly builders: BuilderBook;
  #lands: Lands | null = null;
  readonly #tint: Sprite;
  /** Everything measured in cells. Scaled by the zoom level. */
  readonly #world = new Container();
  /** The land, and what stands on it. Two parts, so that towns at the edge reach into the next copy of the map. */
  readonly #base = new Container();
  readonly #top = new Container();
  /** What a feature drew that names should stay off, in cells. */
  readonly #icons: (() => Iterable<Box>)[] = [];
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
  readonly #looks = new LruCache<Texture>(MOST_LOOKS);
  readonly #haloed = new WeakSet<Text>();
  readonly #markers: { sprite: Sprite; shape: keyof typeof MARKERS; type: number; at: Point }[] = [];
  #mode: MapMode = "political";
  /** Whether land changing hands is still fading in. */
  #fading = false;
  #scale = 1;
  #redraw = 0;
  #labelsMoved = true;
  /** The 3D view, made when it is first needed. Null when the graphics card cannot do it. */
  #deep: DeepLand | null;
  /** The world as a ball. Null when the graphics card cannot do it. */
  readonly #globe: Globe | null;
  #onGlobe = false;
  /** True when the picture on the globe is older than the map. */
  #stale = true;
  readonly #globeListeners: ((on: boolean) => void)[] = [];
  readonly #flatLand: Sprite;
  readonly #plainLand: Sprite;
  readonly #drape: RenderTexture;
  readonly #over: RenderTexture;
  #season: Season = { angle: SUMMER, climate: 0, on: false };
  #newWays: readonly Way[] | null = null;
  readonly #props: { flat: readonly Container[]; list: () => readonly Prop[] }[] = [];
  readonly #still = matchMedia("(prefers-reduced-motion: reduce)");
  #moment: Moment | null = null;
  #lastDraw = 0;
  /** When the next frame was asked for, and how long such frames take to come. */
  #asked = 0;
  #lag = 0;
  #waves = 0;

  static async create(
    parent: HTMLElement,
    layers: TerrainLayers & { cellRegion: Uint16Array },
    world: WorldInfo,
    kin: Kin,
    events: MapEvents,
  ): Promise<MapView> {
    const app = new Application();
    await app.init({ background: OCEAN_DEEP, antialias: false, autoStart: false, resolution: 1, preference: "webgl" });
    app.canvas.id = "map";
    app.canvas.setAttribute("role", "img");
    app.canvas.setAttribute("aria-label", "World map");
    parent.prepend(app.canvas);
    return new MapView(app, layers, world, kin, events);
  }

  private constructor(
    app: Application,
    layers: TerrainLayers & { cellRegion: Uint16Array },
    world: WorldInfo,
    kin: Kin,
    events: MapEvents,
  ) {
    this.#app = app;
    this.#events = events;
    this.#regions = world.regions;
    this.#cellRegion = layers.cellRegion;
    this.builders = new BuilderBook(world.seed, kin, (x, y) => layers.biome[y * world.width + x] ?? 0);
    this.camera = new Camera(world.width, world.height);
    this.#political = new PoliticalLayer(world.width, layers.biome, layers.cellRegion, world.regionCount);
    const picture = (plain: boolean) => new Sprite(pixelTexture(new Uint8Array(paintTerrain(layers, plain).buffer), world.width, world.height));
    this.#flatLand = picture(false);
    this.#plainLand = picture(true);
    this.#plainLand.renderable = false;
    this.#drape = RenderTexture.create({ width: world.width, height: world.height, scaleMode: "nearest" });
    this.#over = RenderTexture.create({ width: world.width, height: world.height, scaleMode: "nearest" });
    const gl = (app.renderer as WebGLRenderer).gl as WebGL2RenderingContext | undefined;
    this.#deep = gl instanceof WebGL2RenderingContext ? new DeepLand(gl, layers) : null;
    this.#globe = gl instanceof WebGL2RenderingContext ? new Globe(gl, world, layers.elevation, layers.biome) : null;
    app.renderer.resetState();
    this.#tint = new Sprite(pixelTexture(this.#political.pixels, world.width, world.height, true));
    this.#base.addChild(this.#flatLand, this.#plainLand, this.#layers.land, this.#tint);
    this.#top.addChild(this.#layers.ground, this.#townLayer, this.#layers.air, this.#layers.sky, this.#markerLayer);
    this.#world.addChild(this.#base, this.#top);
    app.stage.addChild(this.#world, this.#text);
    for (const label of world.labels) this.#addPlace(label);
    this.#listen();
    this.resize();
    this.camera.reset();
  }

  // ---- What the simulation changed ----

  /** `store` may also be a moment in the past. */
  /** With `yearsPerSecond`, land that changed hands fades to its new color instead of jumping. */
  update(store: Moment, lands: Lands, yearsPerSecond = 0): void {
    this.#lands = lands;
    const fadeMs = fadeFor(yearsPerSecond, this.#still.matches);
    const touched = this.#political.update(lands.owner, store.civs, fadeMs);
    if (touched.size > 0) {
      this.#tint.texture.source.update();
      for (const id of touched) this.#placeRealm(id, store.civs.get(id));
    }
    if (this.#political.fading && !this.#fading) {
      this.#fading = true;
      this.#political.fade(performance.now());
      this.#animations.add((now) => {
        this.#political.fade(now);
        this.#tint.texture.source.update();
        this.#fading = this.#political.fading;
        return this.#fading;
      });
    }
    for (const [id, town] of this.#towns) {
      if (!store.standing.has(id)) this.#removeTown(id, town);
    }
    for (const settlement of store.standing.values()) this.#syncTown(settlement, store);
    this.#moment = store;
    if (this.#labelsMoved || touched.size > 0) this.changed();
  }

  select(civ: number): void {
    if (!this.#political.select(civ)) return;
    this.#tint.texture.source.update();
    this.changed();
  }

  /** 0896: dims everything but the realm that is selected, while one is. */
  spotlight(on: boolean): void {
    if (!this.#political.spotlight(on)) return;
    this.#tint.texture.source.update();
    this.changed();
  }

  get spotlit(): boolean {
    return this.#political.spotlit;
  }

  // ---- For features ----

  get mode(): MapMode {
    return this.#mode;
  }

  /** Screen pixels per CSS pixel. */
  get scale(): number {
    return this.#scale;
  }

  /** False where the graphics card cannot draw the land in 3D. */
  get canGoDeep(): boolean {
    return this.#deep !== null;
  }

  /** True while the map is shown as a globe. */
  get onGlobe(): boolean {
    return this.#onGlobe;
  }

  /** Shows the world as a globe, or as a flat map again with the same place in the middle. */
  setGlobe(on: boolean, spot?: Point): void {
    if (!this.#globe || on === this.#onGlobe) return;
    const center = spot ?? (on ? this.camera.center : this.#globe.center);
    this.#onGlobe = on;
    this.#events.hover(null, { x: 0, y: 0 });
    if (on) {
      this.camera.flatten();
      this.#globe.open(center, performance.now());
    } else {
      for (const { text } of this.#towns.values()) text.alpha = 1;
      this.camera.zoom = 2;
      this.camera.flatten();
      this.camera.lookAt(center);
    }
    this.#labelsMoved = true;
    for (const listener of this.#globeListeners) listener(on);
    this.changed();
  }

  whenGlobe(listener: (on: boolean) => void): void {
    this.#globeListeners.push(listener);
  }

  /** The spot of the map under a screen position, in cells. Far off the map when there is none. */
  toMap(screen: Point): Point {
    if (!this.#onGlobe) return this.camera.toMap(screen);
    return this.#globe!.at(screen) ?? { x: -1e6, y: -1e6 };
  }

  /** Whether zooming in shows the land in 3D. */
  setDeep(on: boolean): void {
    this.camera.ground = on && this.#deep ? this.#deep.heights : null;
    this.#labelsMoved = true;
    this.changed();
  }

  /** Things that stand on the land in 3D, and the flat containers they take the place of. */
  addProps(flat: readonly Container[], list: () => readonly Prop[]): void {
    this.#props.push({ flat, list });
  }

  /** Roads, railways and sea lanes for the 3D view. Call it only when they changed. */
  setWays(ways: readonly Way[]): void {
    // They wait for the next 3D frame. Touching the graphics card between frames confuses Pixi about
    // its clear color, and then the sea floods the land.
    this.#newWays = ways;
    this.changed();
  }

  /** The time of the year in the 3D view. */
  setSeason(season: Season): void {
    this.#season = season;
  }

  /** Names on the flat map stay off these places, or get a pale edge where they cannot. */
  addIcons(list: () => Iterable<Box>): void {
    this.#icons.push(list);
  }

  /** Names have to find their places again before the next frame. */
  relabel(): void {
    this.#labelsMoved = true;
    this.changed();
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
    let at = this.camera.toScreen({ x, y });
    if (this.#onGlobe) {
      const spot = this.#globe!.toScreen({ x, y });
      at = spot.front > 0 ? spot : { x: -1e5, y: -1e5 };
    }
    return { x: at.x / this.#scale, y: at.y / this.#scale };
  }

  /** Moves the map so this spot is in the middle. Keeps the zoom. */
  centerOn(x: number, y: number): void {
    this.camera.lookAt({ x, y });
    if (this.#onGlobe) this.#globe!.turnTo({ x, y }, performance.now());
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
    const entry = { sprite: marker, shape, type: event.type, at: { x: spot.x, y: spot.y } } as const;
    this.#markers.push(entry);
    const remove = () => {
      const index = this.#markers.indexOf(entry);
      if (index < 0) return;
      this.#markers.splice(index, 1);
      marker.destroy();
      this.changed();
    };
    setTimeout(remove, MARKER_MS);
    if (this.#markers.length > MOST_MARKERS) this.#markers.shift()?.sprite.destroy();
    this.changed();
  }

  /** Centers the map on a region. Panels covering the sides are taken into account. */
  jumpTo(region: number, covered: { left: number; right: number }): void {
    const spot = this.#regions[region - 1];
    if (!spot) return;
    if (this.#onGlobe) return this.centerOn(spot.x, spot.y);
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
    this.#globe?.resize(width, height);
    for (const text of this.#text.children) text.scale.set(this.#scale);
    this.#labelsMoved = true;
    this.changed();
  }

  /** Out beyond the whole map lies the globe. From there one step in lands on the spot under the pointer. */
  zoomBy(direction: 1 | -1, anchor?: Point): void {
    if (this.#onGlobe) {
      if (direction > 0) this.setGlobe(false, (anchor && this.#globe!.at(anchor)) ?? undefined);
      return;
    }
    if (!this.camera.step(direction, anchor)) {
      if (direction < 0) this.setGlobe(true);
      return;
    }
    this.#labelsMoved = true;
    this.changed();
  }

  recenter(): void {
    this.setGlobe(false);
    this.camera.reset();
    this.#labelsMoved = true;
    this.changed();
  }

  /** Asks for one redraw before the next frame. */
  changed(): void {
    this.#stale = true;
    this.#again();
  }

  /** One more frame. The map itself is the same as before. */
  #again(): void {
    if (this.#redraw) return;
    this.#asked = performance.now();
    this.#redraw = requestAnimationFrame(() => {
      this.#redraw = 0;
      this.#lag += (Math.min(1000, performance.now() - this.#asked) - this.#lag) * 0.3;
      this.#draw();
    });
  }

  /**
   * 0077: the map as it looks now, as a PNG. Without borders, the realms' colors are left off.
   * The frame is drawn and read in the same task, before the browser clears the canvas.
   */
  picture(borders: boolean): Promise<Blob | null> {
    const shown = this.#tint.visible;
    if (!borders) this.#tint.visible = false;
    this.#draw();
    const done = new Promise<Blob | null>((resolve) => this.#app.canvas.toBlob(resolve, "image/png"));
    this.#tint.visible = shown;
    this.changed();
    return done;
  }

  #draw(): void {
    const now = performance.now();
    const gliding = this.camera.glide(this.#still.matches ? 1e6 : Math.min(60, now - this.#lastDraw));
    this.#lastDraw = now;
    if (gliding) this.#labelsMoved = true;
    for (const step of this.#animations) if (!step(now)) this.#animations.delete(step);
    const deep = this.camera.deep;
    if (this.#onGlobe) return this.#drawGlobe(now);
    if (deep) this.#drawDeep(now);
    else this.#drawFlat();
    const { dataset } = this.#app.canvas;
    dataset.zoom = String(this.camera.zoom);
    dataset.view = gliding ? "gliding" : deep ? "deep" : "flat";
    if (this.#animations.size > 0 || gliding) this.changed();
    else if (deep && !this.#still.matches && !this.#waves) {
      this.#waves = window.setTimeout(() => {
        this.#waves = 0;
        if (!document.hidden) this.changed();
      }, this.#lag > SLOW_MS ? Math.min(2500, this.#lag * 8) : WAVE_MS);
    }
  }

  #drawFlat(): void {
    const { zoom, offset } = this.camera;
    this.#showLayers("all");
    this.#tint.alpha = 1;
    if (this.#labelsMoved) this.#arrangeLabels();
    // The map repeats to the east and west. First the land of every copy, then what stands on it, then the names.
    const { renderer } = this.#app;
    const lands = this.camera.copies();
    const near = this.camera.copies(Math.max(NAME_REACH * this.#scale, 60 * zoom));
    const at = new Matrix();
    lands.forEach((x, i) => renderer.render({ container: this.#base, transform: at.set(zoom, 0, 0, zoom, x, offset.y), clear: i === 0 }));
    for (const x of near) renderer.render({ container: this.#top, transform: at.set(zoom, 0, 0, zoom, x, offset.y), clear: false });
    for (const x of near) renderer.render({ container: this.#text, transform: at.set(1, 0, 0, 1, x, offset.y), clear: false });
  }

  /** Which parts of the flat map to draw. In 3D it is painted on the land in two pictures: what lies
   * on the ground, and what hangs over everything. */
  #showLayers(which: "all" | "ground" | "over" | "none"): void {
    const all = which === "all";
    const { land, ground, air, sky } = this.#layers;
    this.#world.renderable = which !== "none";
    this.#flatLand.renderable = this.#townLayer.renderable = this.#markerLayer.renderable = all;
    this.#plainLand.renderable = which === "ground";
    for (const part of [land, this.#tint, ground]) part.renderable = all || which === "ground";
    for (const part of [air, sky]) part.renderable = all || which === "over";
    for (const { flat } of this.#props) for (const part of flat) part.renderable = all;
  }

  #drawDeep(now: number): void {
    const renderer = this.#app.renderer as WebGLRenderer;
    this.#syncLand();
    this.#world.position.set(0, 0);
    this.#world.scale.set(1);
    // Realm colors step back as the land itself gets interesting.
    this.#tint.alpha = Math.min(1, Math.max(0.4, 1.45 - 0.2 * Math.log2(this.camera.scale)));
    for (const [which, target] of [["ground", this.#drape], ["over", this.#over]] as const) {
      this.#showLayers(which);
      renderer.render({ container: this.#world, target, clear: true, clearColor: [0, 0, 0, 0] });
    }
    const time = this.#still.matches ? 0 : now / 1000;
    const props = this.#props.flatMap(({ list }) => list());
    for (const { shape, type, at } of this.#markers) {
      props.push({
        model: `marker ${shape}`, carve: { grid: MARKERS[shape], unit: 0.34, thick: 2 }, x: at.x, y: at.y,
        lift: 6 + Math.sin(time * 3) * 0.3, turn: Math.sin(time * 1.6) * 0.6, color: SHADE.event + type,
      });
    }
    if (this.#newWays) this.#deep!.setWays(this.#newWays);
    this.#newWays = null;
    const picture = (target: RenderTexture) => renderer.texture.getGlSource(target.source).texture;
    this.#deep!.draw(this.camera, this.#app.canvas, { drape: picture(this.#drape), over: picture(this.#over), props, time, season: this.#season, bare: this.#mode !== "political" && this.#mode !== "terrain", density: this.#scale });
    renderer.resetState();

    this.#showLayers("none");
    this.#text.position.set(0, 0);
    if (this.#labelsMoved) this.#arrangeDeepLabels();
    renderer.render({ container: this.#app.stage, clear: false });
  }

  #drawGlobe(now: number): void {
    const renderer = this.#app.renderer as WebGLRenderer;
    const globe = this.#globe!;
    const still = this.#still.matches;
    const moving = globe.step(now, still);
    if (this.#stale) {
      this.#stale = false;
      this.#showLayers("all");
      // The globe has its own night, and nothing hangs in the sky of a paper map.
      this.#layers.sky.renderable = false;
      this.#tint.alpha = 1;
      this.#world.position.set(0, 0);
      this.#world.scale.set(1);
      renderer.render({ container: this.#world, target: this.#drape, clear: true, clearColor: [0, 0, 0, 0] });
      // Towns at the edge of the map reach into the other side.
      for (const x of [-this.camera.map.width, this.camera.map.width]) {
        renderer.render({ container: this.#top, target: this.#drape, transform: new Matrix(1, 0, 0, 1, x, 0), clear: false });
      }
    }
    const lamps = [...this.#towns.values()]
      .map(({ settlement }) => settlement)
      .filter(({ civ }) => (this.#moment?.civs.get(civ)?.age ?? 0) >= AGE.industrial);
    const plain = this.#mode === "political" || this.#mode === "terrain";
    globe.draw({ map: renderer.texture.getGlSource(this.#drape.source).texture, lamps, time: still ? 0 : now / 1000, clouds: this.#season.on && plain, density: this.#scale }, still);
    renderer.resetState();

    this.#showLayers("none");
    this.#text.position.set(0, 0);
    this.#arrangeDeepLabels();
    renderer.render({ container: this.#app.stage, clear: false });
    const { dataset } = this.#app.canvas;
    dataset.zoom = "globe";
    dataset.view = "globe";
    if (this.#animations.size > 0) this.changed();
    else if (moving && !document.hidden) this.#again();
  }

  /** Tells the 3D view which settlements stand. */
  #syncLand(): void {
    const moment = this.#moment;
    if (!moment) return;
    // 0228: sea routes calling at each town, so harbors grow with trade.
    const ships = new Map<number, number>();
    for (const route of moment.routes?.values() ?? []) {
      if (route.kind !== 1 || (route.closedYear !== null && route.closedYear <= moment.year) || route.openedYear > moment.year) continue;
      for (const end of [route.from, route.to]) ships.set(end, (ships.get(end) ?? 0) + 1);
    }
    const looks = [...this.#towns.values()].map(({ settlement, capital }) => {
      const civ = moment.civs.get(settlement.civ);
      const age = civ?.age ?? 0;
      return {
        id: settlement.id, x: settlement.x + 0.5, y: settlement.y + 0.5, size: settlement.size, age, group: ageGroup(age),
        color: civ?.color ?? 0, capital, ships: ships.get(settlement.id) ?? 0, ...this.builders.of(settlement, civ, this.#lands),
      };
    });
    this.#deep!.setTowns(looks);
  }

  // ---- Names ----

  /** Places every name for the current zoom and hides those that would overlap a more important one. */
  #arrangeLabels(): void {
    this.#labelsMoved = false;
    const zoom = this.camera.zoom;
    const round = this.camera.map.width * zoom;
    const items: { text: Text; box: Box }[] = [];
    const icons = this.#icons.flatMap((list) => [...list()]).map(({ x, y, width, height }) => ({ x: x * zoom, y: y * zoom, width: width * zoom, height: height * zoom }));
    const onIcon = (box: Box) => icons.reduce((sum, icon) => sum + overlap(box, icon, round), 0);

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
      const box = this.#findRoom(label, [...names, ...sprites.map((sprite) => sprite.box), ...icons]);
      text.position.set(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
      names.push(box);
      items.push({ text, box });
    }
    // A town under a realm name is left out, unless it is a capital.
    for (const { town, box } of sprites) {
      town.sprite.visible = town.capital || !names.some((name) => overlap(name, box, round) > 0);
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
      const [w, h] = [text.width, text.height];
      const beside = 9 * zoom + w / 2;
      const middle = (settlement.y - 4) * zoom - h / 2;
      // Below the town, unless a mountain or a monument stands there. Then above it or to a side.
      const spots = [[x, y], [x, (settlement.y - (capital ? 23 : 11)) * zoom - h], [x + beside, middle], [x - beside, middle]] as const;
      const boxes = spots.map(([cx, top]) => ({ x: cx - w / 2, y: top, width: w, height: h }));
      const box = boxes.reduce((best, next) => (onIcon(next) < onIcon(best) ? next : best));
      text.position.set(Math.round(box.x + w / 2), Math.round(box.y));
      items.push({ text, box });
    }

    for (const { text, at, sea } of this.#places) {
      const [x, y] = [Math.round(at.x * zoom), Math.round(at.y * zoom)];
      text.position.set(x, y);
      text.visible = sea;
      if (sea) {
        this.#halo(text, false);
        continue;
      }
      // The name of a range moves up or down to where it covers the least of its peaks.
      const line = Math.round(text.height / 2);
      const places = [0, -1, 1, -2, 2, -3, 3].map((step) => turnedBox(x, y + step * line, text.width / 1.2, text.height / 1.4, text.angle));
      const box = places.reduce((best, next) => (onIcon(next) < onIcon(best) ? next : best));
      text.position.set(x, Math.round(box.y + box.height / 2));
      if (!sprites.some((sprite) => sprite.town.sprite.visible && overlap(sprite.box, box, round) > 0)) items.push({ text, box });
    }

    const fits = fitBoxes(items.map((item) => item.box), 3, round);
    items.forEach((item, index) => {
      item.text.visible = fits[index]!;
      if (fits[index]) this.#halo(item.text, onIcon(item.box) > 0);
    });
  }

  /** Where a spot is on screen in 3D or on the globe, or null behind the globe. */
  #project(spot: Point, lift: number): Point | null {
    if (!this.#onGlobe) return this.camera.toScreen(spot, lift);
    const at = this.#globe!.toScreen(spot, 0.01);
    return at.front > 0.45 ? at : null;
  }

  /** The same for the 3D view and the globe, where every name stands over its place. */
  #arrangeDeepLabels(): void {
    this.#labelsMoved = false;
    const { width, height } = this.#app.renderer;
    const items: { text: Text; box: Box }[] = [];
    const show = (text: Text, at: Point | null, under = false): void => {
      text.visible = false;
      if (!at) return;
      const [w, h] = [text.width, text.height];
      if (at.x < -w || at.y < -h || at.x > width + w || at.y > height + h) return;
      const [x, y] = [Math.round(at.x), Math.round(at.y)];
      text.position.set(x, y);
      items.push({ text, box: { x: x - w / 2, y: under ? y : y - h / 2, width: w, height: h } });
    };
    const realms = [...this.#realms.entries()].sort(([a, one], [b, two]) => two.land.length - one.land.length || a - b);
    for (const [, label] of realms) {
      label.text.visible = false;
      if (this.#mode === "terrain") continue;
      if (!label.region || !label.land.includes(label.region)) this.#findRoom(label, []);
      const spot = this.#regions[label.region - 1];
      if (spot) show(label.text, this.#project(spot, 3));
    }
    const towns = [...this.#towns.values()].sort(
      (a, b) => Number(b.capital) - Number(a.capital) || b.settlement.size - a.settlement.size || a.settlement.id - b.settlement.id,
    );
    for (const { text, settlement, capital } of towns) {
      if (this.#onGlobe) {
        show(text, capital ? this.#project({ x: settlement.x + 0.5, y: settlement.y + 2 }, 0) : null, true);
        continue;
      }
      const below = settlement.y + 1 + TOWN_REACH[settlement.size]! * 1.1;
      show(text, this.camera.toScreen({ x: settlement.x + 0.5, y: below }), true);
    }
    for (const { text, at } of this.#places) show(text, this.#project(at, 1));
    const fits = fitBoxes(items.map((item) => item.box));
    items.forEach((item, index) => {
      item.text.visible = fits[index]!;
      if (fits[index]) this.#halo(item.text, true);
    });
  }

  /** Hills and roofs are busy, so names on them get a pale edge. */
  #halo(text: Text, on: boolean): void {
    if (this.#haloed.has(text) === on) return;
    if (on) this.#haloed.add(text);
    else this.#haloed.delete(text);
    const light = text.style.fill === COAST_FOAM;
    text.style.stroke = on ? { color: light ? OCEAN_DEEP : PAPER, width: 3, alpha: 0.55, join: "round" } : { width: 0 };
  }

  /** Finds the spot near the middle of a realm where its name covers the least. */
  #findRoom(label: RealmLabel, taken: readonly Box[]): Box {
    const zoom = this.camera.zoom;
    const { width, height } = label.text;
    let best: { cost: number; region: number; box: Box } | null = null;
    for (const region of label.land) {
      const spot = this.#regions[region - 1]!;
      const away = Math.hypot(across(label.middle.x, spot.x, this.camera.map.width), spot.y - label.middle.y);
      if (away > LABEL_REACH && best) continue;
      const box = turnedBox(spot.x * zoom, spot.y * zoom, width, height, 0);
      const covered = taken.reduce((sum, other) => sum + overlap(box, other, this.camera.map.width * zoom), 0) / (width * height);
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
    // Measured from one region, because the realm may lie across the edge of the map.
    const first = this.#regions[land[0]! - 1]!.x;
    for (const region of land) {
      const spot = this.#regions[region - 1]!;
      const size = this.#political.sizeOf(region);
      x += (first + across(first, spot.x, this.camera.map.width)) * size;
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
    const civ = store.civs.get(settlement.civ);
    const age = ageGroup(civ?.age ?? 0);
    const variant = variantOf(settlement.id);
    // Until industry, towns on the flat map follow the style of their people too.
    let built: ReturnType<BuilderBook["look"]> | null = null;
    if (age === 0 && settlement.size <= 4) {
      const { folk, biome } = this.builders.home(settlement, civ, this.#lands);
      built = this.builders.look(folk, biome, settlement.id % 3, civ?.age ?? 0);
    }
    // Everything the sprite depends on, so it is repainted only when one of these changes.
    const look = `${settlement.size}-${age}-${built?.code ?? variant}-${color}-${capital}`;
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
      const grid = built ? townSprite(settlement.size, built.style, built.letters) : settlementGrid(settlement.size, age + 3, variant);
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

  /** Keys of looks a live sprite holds right now. They must never be destroyed under it. */
  #looksInUse(): Set<string> {
    const used = new Set<string>();
    for (const town of this.#towns.values()) if (town.look) used.add(`town-${town.look}`);
    for (const marker of this.#markers) used.add(`marker-${marker.shape}-${marker.type}`);
    return used;
  }

  /** Each sprite is painted once per color and then shared. The oldest look no sprite holds is let go. */
  #look(key: string, grid: readonly string[], color: string, dark: string): Texture {
    const held = this.#looks.get(key);
    if (held) return held;
    const texture = pixelTexture(paintSprite(grid, color, dark), grid[0]!.length, grid.length);
    const live = this.#looksInUse();
    let { excess } = this.#looks.set(key, texture);
    while (excess > 0) {
      // A live sprite holds the oldest look. Rather than destroy under it, the cache stays over
      // its cap and the next paint after the town drops it evicts it.
      const oldest = this.#looks.oldest();
      if (!oldest || live.has(oldest.key)) break;
      this.#looks.dropOldest();
      // Shared and never rendered on its own, so the GPU texture and its pixel buffer can go.
      oldest.value.destroy(true);
      excess -= 1;
    }
    return texture;
  }

  // ---- Mouse ----

  /** Turns a mouse event into device pixels. */
  #at(event: MouseEvent): Point {
    return { x: event.clientX * this.#scale, y: event.clientY * this.#scale };
  }

  #townAt(point: Point): Settlement | null {
    if (this.camera.deep) return this.#deepTownAt(point);
    const { x, y } = this.toMap(point);
    let best: { away: number; settlement: Settlement } | null = null;
    for (const { settlement, sprite } of this.#towns.values()) {
      if (!sprite.visible && !this.#onGlobe) continue;
      const [dx, dy] = [Math.abs(across(settlement.x, x, this.camera.map.width)), settlement.y - 7 - y];
      if (dx > 9 || Math.abs(dy) > 9) continue;
      const away = Math.hypot(dx, dy);
      if (!best || away < best.away) best = { away, settlement };
    }
    return best?.settlement ?? null;
  }

  #deepTownAt(point: Point): Settlement | null {
    let best: { away: number; settlement: Settlement } | null = null;
    for (const { settlement } of this.#towns.values()) {
      const at = this.camera.toScreen({ x: settlement.x + 0.5, y: settlement.y + 0.5 }, 0.4);
      const reach = Math.max(12 * this.#scale, TOWN_REACH[settlement.size]! * this.camera.scale);
      const away = Math.hypot(at.x - point.x, (at.y - point.y) * 1.3);
      if (away < reach && (!best || away < best.away)) best = { away, settlement };
    }
    return best?.settlement ?? null;
  }

  #civAt(point: Point): number {
    const town = this.#townAt(point);
    if (town) return town.civ;
    return this.#political.ownerOf(this.#regionAt(point));
  }

  #regionAt(point: Point): number {
    const { x, y } = this.toMap(point);
    const { width, height } = this.camera.map;
    if (x < 0 || y < 0 || x >= width || y >= height) return 0;
    return this.#cellRegion[Math.floor(y) * width + Math.floor(x)]!;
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
      if (this.#onGlobe) this.#globe!.hold(true, performance.now());
    });
    canvas.addEventListener("pointermove", (event) => {
      const now = this.#at(event);
      const page = { x: event.clientX, y: event.clientY };
      if (!held) {
        const town = this.#townAt(now);
        canvas.classList.toggle("pointing", town !== null);
        this.#events.hover(town, page, town ? 0 : this.#regionAt(now));
        return;
      }
      if (pressed && Math.hypot(page.x - pressed.x, page.y - pressed.y) < CLICK_SLOP) return;
      pressed = null;
      canvas.classList.add("dragging");
      this.#events.hover(null, page);
      if (this.#onGlobe) this.#globe!.drag(now.x - held.x, now.y - held.y);
      else this.camera.pan(now.x - held.x, now.y - held.y);
      if (this.camera.deep) this.#labelsMoved = true;
      held = now;
      this.changed();
    });
    canvas.addEventListener("pointerup", (event) => {
      if (!pressed) return;
      const at = this.#at(event);
      const town = this.#townAt(at);
      this.#events.pick(this.#civAt(at), town, town?.region ?? this.#regionAt(at));
    });
    for (const type of ["pointerup", "pointercancel"] as const) {
      canvas.addEventListener(type, () => {
        if (held && this.#onGlobe) this.#globe!.hold(false, performance.now());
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
