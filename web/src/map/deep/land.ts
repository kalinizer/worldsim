import type { Camera } from "../camera";
import type { Season } from "../season";
import { Heights, scatter } from "./heights";
import { buildShape } from "./kit";
import { addLife } from "./life";
import { CORNER_BYTES, carve, type Mesh } from "./mesh";
import { MODELS } from "./models";
import { PAIRS, SHADE } from "./palette-pairs";
import { plantSquare } from "./plants";
import { LAND_FRAGMENT, LAND_VERTEX, LAST_FRAGMENT, LAST_VERTEX, THING_FRAGMENT, THING_VERTEX } from "./shaders";
import { SMOKE, THING, planTown, put, type Placing, type Things, type TownLook, type TownPlan } from "./towns";

/** A way across the map: a trail, a railway, a highway or a sea lane. */
export interface Way {
  cells: readonly (readonly [number, number])[];
  model: "road" | "rail" | "highway" | "wake";
}

/** Something a feature puts on the map: a model by name, or a sprite that is carved into a solid. */
export interface Prop extends Placing {
  model: string;
  carve?: { grid: readonly string[]; unit: number; thick?: number };
}

interface Cells {
  width: number;
  height: number;
  biome: Uint8Array;
  elevation: Uint8Array;
  flags: Uint8Array;
}

interface Picture {
  drape: WebGLTexture;
  over: WebGLTexture;
  props: readonly Prop[];
  /** Few trees, so the colors of the map can be read. */
  bare: boolean;
  /** Seconds, for waves and smoke. */
  time: number;
  season: Season;
  /** Screen pixels per CSS pixel. */
  density: number;
}

const SQUARE = 48;
const LYING = new Set(["dirt", "road", "field", "rail", "highway", "wake"]);
/** Draw order on the ground, bottom first. */
const GROUND_ORDER = ["wake", "road", "highway", "rail", "dirt", "field"];
/** Below this many pixels per cell, towns are drawn with fewer, larger buildings. */
const FAR = 5.8;
/** Plants that lose their leaves. */
const LEAFY = new Set(["oak", "bush"]);
/** About 30 MB on the graphics card. */
const MOST_CORNERS = 1_500_000;
const NO_SHADOW = new Set(["puff", "satellite", "crater", "rain", "snowfall", "whale", "spout"]);
const USE = { stand: 0, lie: 1, shadow: 2, plant: 3, plantShadow: 4 } as const;
/** Small pictures are about this high, whatever the window. */
const LINES = 400;

interface Batch {
  buffer: WebGLBuffer;
  ranges: { model: string; first: number; count: number }[];
}

/** Draws the land close up: hills, trees, towns and traffic in low-poly 3D, small and then blown up.
 * Uses the same canvas as the flat map, so the caller has to reset its own graphics state afterwards. */
export class DeepLand {
  readonly heights: Heights;
  readonly #gl: WebGL2RenderingContext;
  readonly #cells: Cells;
  readonly #land: Program;
  readonly #thing: Program;
  readonly #last: Program;
  readonly #empty: WebGLVertexArrayObject;
  readonly #shapes: WebGLVertexArrayObject;
  #shapeBuffer: WebGLBuffer;
  /** Shapes that still have to go to the graphics card, with their first corner. */
  readonly #packed: { at: number; data: ArrayBuffer }[] = [];
  readonly #meshes = new Map<string, { first: number; count: number }>();
  #corners = 0;
  /** How many corners fit in the buffer. */
  #room = 0;
  readonly #textures: { height: WebGLTexture; kind: WebGLTexture; pairs: WebGLTexture; clear: WebGLTexture };
  readonly #clear: Uint8Array<ArrayBuffer>;
  readonly #plants = new Map<number, Batch>();
  readonly #towns = new Map<number, { look: TownLook; key: string; near: TownPlan | null; far: TownPlan | null }>();
  readonly #ways = new Map<number, Batch>();
  #townsChanged = true;
  #clearKey = "";
  #townBatch: Batch;
  #townKey = "";
  #propBatch: Batch;
  #grid = { columns: 0, rows: 0, buffer: null as WebGLBuffer | null };
  #target = { width: 0, height: 0, frame: null as WebGLFramebuffer | null, color: null as WebGLTexture | null, depth: null as WebGLTexture | null };

  constructor(gl: WebGL2RenderingContext, cells: Cells) {
    this.#gl = gl;
    this.#cells = cells;
    this.heights = new Heights(cells);
    this.#land = new Program(gl, LAND_VERTEX, LAND_FRAGMENT);
    this.#thing = new Program(gl, THING_VERTEX, THING_FRAGMENT);
    this.#last = new Program(gl, LAST_VERTEX, LAST_FRAGMENT);
    this.#empty = gl.createVertexArray();
    this.#shapes = gl.createVertexArray();
    this.#shapeBuffer = gl.createBuffer();
    const { width, height } = cells;
    this.#clear = new Uint8Array(width * height);
    const kinds = Uint8Array.from(cells.biome, (biome, i) => biome | ((cells.flags[i]! & 1) << 4));
    const pairs = new Uint8Array(PAIRS.flatMap(([main, dark]) => [...main, 255, ...dark, 255]));
    this.#unpack();
    this.#textures = {
      height: this.#texture(gl.R32F, width + 1, height + 1, gl.RED, gl.FLOAT, this.heights.corners),
      kind: this.#texture(gl.R8UI, width, height, gl.RED_INTEGER, gl.UNSIGNED_BYTE, kinds),
      pairs: this.#texture(gl.RGBA8, 2, PAIRS.length, gl.RGBA, gl.UNSIGNED_BYTE, pairs),
      clear: this.#texture(gl.R8, width, height, gl.RED, gl.UNSIGNED_BYTE, this.#clear),
    };
    this.#townBatch = { buffer: gl.createBuffer(), ranges: [] };
    this.#propBatch = { buffer: gl.createBuffer(), ranges: [] };
    for (const [name, build] of Object.entries(MODELS)) this.#addMesh(name, build());
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  // ---- What stands on the map ----

  setTowns(looks: readonly TownLook[]): void {
    const here = new Set<number>();
    for (const look of looks) {
      here.add(look.id);
      const key = `${look.x},${look.y},${look.size},${look.age},${look.color},${look.capital},${look.folk},${look.ruler},${look.faith}${look.faithColor}`;
      const known = this.#towns.get(look.id);
      if (known?.key === key) continue;
      this.#towns.set(look.id, { look, key, near: null, far: null });
      this.#townsChanged = true;
    }
    for (const id of this.#towns.keys()) {
      if (here.has(id)) continue;
      this.#towns.delete(id);
      this.#townsChanged = true;
    }
  }

  setWays(ways: readonly Way[]): void {
    const gl = this.#gl;
    const across = Math.ceil(this.#cells.width / SQUARE);
    const squares = new Map<number, Things>();
    for (const { cells, model } of ways) {
      // The steps from cell to cell are smoothed into a curve.
      const spot = (i: number) => {
        let [x, y, count] = [0, 0, 0];
        for (let k = Math.max(0, i - 2); k <= Math.min(cells.length - 1, i + 2); k++) {
          x += cells[k]![0];
          y += cells[k]![1];
          count++;
        }
        return [x / count + 0.5, y / count + 0.5] as const;
      };
      const stride = model === "wake" ? 3 : 1;
      for (let i = 0; i + 1 < cells.length; i += stride) {
        const [[x0, y0], [x1, y1]] = [spot(i), spot(i + 1)];
        const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
        const square = Math.floor(y / SQUARE) * across + Math.floor(x / SQUARE);
        let things = squares.get(square);
        if (!things) squares.set(square, (things = new Map()));
        const long = Math.hypot(x1 - x0, y1 - y0) + 0.12;
        const [size, tall] = model === "wake" ? [0.7, 0.14] : model === "road" ? [long, 0.26] : model === "rail" ? [long, 0.4] : [long, 0.5];
        put(things, model, { x, y, turn: Math.atan2(y1 - y0, x1 - x0), size, tall, color: model === "road" ? SHADE.earth : SHADE.paving });
      }
    }
    for (const [square, batch] of this.#ways) {
      if (squares.has(square)) continue;
      gl.deleteBuffer(batch.buffer);
      this.#ways.delete(square);
    }
    for (const [square, things] of squares) {
      let batch = this.#ways.get(square);
      if (!batch) this.#ways.set(square, (batch = { buffer: gl.createBuffer(), ranges: [] }));
      this.#upload(batch, things, gl.STATIC_DRAW);
    }
  }

  /** True on land that is not a river. */
  readonly #dry = (x: number, y: number): boolean => {
    const { width, height, biome, flags } = this.#cells;
    if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) return false;
    const i = Math.floor(y) * width + Math.floor(x);
    return biome[i]! >= 2 && (flags[i]! & 1) === 0 && this.heights.at(x, y) > 0.12;
  };

  /** Cuts the trees down where people live. */
  #clearWoods(): void {
    const key = [...this.#towns.values()].map(({ look }) => `${look.id}.${look.size}`).join();
    if (key === this.#clearKey) return;
    this.#clearKey = key;
    const { width, height } = this.#cells;
    this.#clear.fill(0);
    for (const { look } of this.#towns.values()) {
      const inner = [2, 4, 6.5, 7, 7, 8.5, 9, 9][look.size]!;
      const outer = inner * 1.7;
      for (let y = Math.max(0, Math.floor(look.y - outer)); y < Math.min(height, look.y + outer); y++) {
        for (let x = Math.max(0, Math.floor(look.x - outer)); x < Math.min(width, look.x + outer); x++) {
          const away = Math.hypot(x + 0.5 - look.x, y + 0.5 - look.y);
          const cut = away < inner ? 255 : 255 * Math.max(0, 1 - (away - inner) / (outer - inner)) ** 1.5;
          this.#clear[y * width + x] = Math.max(this.#clear[y * width + x]!, cut);
        }
      }
    }
    const gl = this.#gl;
    this.#unpack();
    gl.bindTexture(gl.TEXTURE_2D, this.#textures.clear);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RED, gl.UNSIGNED_BYTE, this.#clear);
  }

  // ---- Drawing ----

  draw(camera: Camera, canvas: { width: number; height: number }, picture: Picture): void {
    const gl = this.#gl;
    const eye = camera.eye;
    const bounds = camera.bounds;
    const pixel = Math.max(1, Math.round(canvas.height / LINES), eye.scale < 6 ? 1 : 2 * Math.round(picture.density));
    const low = { width: Math.ceil(canvas.width / pixel), height: Math.ceil(canvas.height / pixel) };

    // Everything that needs uploads comes first, before the state is set.
    if (this.#townsChanged) this.#clearWoods();
    const seen = [...this.#towns.values()].filter(({ look: { x, y } }) => x > bounds.left - 12 && x < bounds.right + 12 && y > bounds.top - 14 && y < bounds.bottom + 16);
    const far = eye.scale < FAR;
    const townKey = `${far} ${seen.map(({ look }) => look.id).join()}`;
    if (this.#townsChanged || townKey !== this.#townKey) {
      const all: Things = new Map();
      for (const town of seen) {
        const plan = far ? (town.far ??= planTown(town.look, this.#dry, true)) : (town.near ??= planTown(town.look, this.#dry));
        for (const [model, list] of plan.things) {
          const sum = all.get(model);
          if (sum) for (const value of list) sum.push(value);
          else all.set(model, [...list]);
        }
      }
      // Styles are built when they first come into view. When too many have piled up, start over.
      if (this.#corners > MOST_CORNERS) this.#forgetStyles();
      for (const model of all.keys()) {
        if (this.#meshes.has(model)) continue;
        const mesh = buildShape(model);
        if (mesh) this.#addMesh(model, mesh);
      }
      this.#upload(this.#townBatch, all, gl.DYNAMIC_DRAW);
      this.#townKey = townKey;
      this.#townsChanged = false;
    }
    const moving: Things = new Map();
    for (const prop of picture.props) {
      if (prop.x < bounds.left - 8 || prop.x > bounds.right + 8 || prop.y < bounds.top - 10 || prop.y > bounds.bottom + 14) continue;
      if (!this.#meshes.has(prop.model)) {
        const mesh = prop.carve ? carve(prop.carve.grid, prop.carve.unit, prop.carve.thick) : buildShape(prop.model);
        if (!mesh) continue;
        this.#addMesh(prop.model, mesh);
      }
      put(moving, prop.model, prop);
    }
    if (eye.scale > 7) {
      for (const { near, look } of seen) {
        near?.chimneys.slice(0, 10).forEach(([x, y, top], n) => {
          for (let k = 0; k < 3; k++) {
            const age = (picture.time * 0.22 + k / 3 + scatter(look.id, n)) % 1;
            put(moving, "puff", { x: x - 0.6 + age * 1.6, y: y - 0.75, lift: top + age * 2, size: 0.5 + age * 1.1, turn: age * 2, color: SMOKE, seed: 0.85 * (1 - age) });
          }
        });
      }
    }
    if (!picture.bare) addLife(moving, seen, { cells: this.#cells, dry: this.#dry, bounds, scale: eye.scale, time: picture.time });
    this.#upload(this.#propBatch, moving, gl.STREAM_DRAW);
    const plants = this.#squaresIn(bounds, (square, left, top) => {
      let batch = this.#plants.get(square);
      if (!batch) {
        batch = { buffer: gl.createBuffer(), ranges: [] };
        this.#upload(batch, plantSquare(this.#cells, left, top, SQUARE), gl.STATIC_DRAW);
        this.#plants.set(square, batch);
      }
      return batch;
    });
    if (this.#packed.length > 0) this.#uploadMeshes();
    this.#resize(low.width, low.height);

    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.colorMask(true, true, true, true);
    gl.frontFace(gl.CCW);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#target.frame);
    gl.viewport(0, 0, low.width, low.height);
    // Not gl.clearColor: the flat map remembers its own and would not notice the change.
    gl.clearBufferfv(gl.COLOR, 0, [0.56, 0.67, 0.69, 0]);
    gl.clearBufferfv(gl.DEPTH, 0, [1]);

    const bind = (program: Program) => {
      gl.useProgram(program.handle);
      program.set("uLook", eye.x, eye.y, eye.z);
      program.set("uEye", eye.away, eye.sin, eye.cos, eye.scale);
      program.set("uView", canvas.width, canvas.height);
      program.set("uLow", low.width, low.height);
      program.set("uMap", this.#cells.width, this.#cells.height);
      program.set("uRise", eye.rise);
      program.set("uTime", picture.time % 3600);
      program.set("uSeason", picture.season.angle, picture.season.climate, picture.season.on && !picture.bare ? 1 : 0);
      program.set("uSnap", eye.scale >= 14 ? 1 : 0);
      program.texture("uHeight", 0, this.#textures.height);
      program.texture("uDrape", 1, picture.drape);
      program.texture("uOver", 2, picture.over);
      program.texture("uKind", 3, this.#textures.kind);
      program.texture("uPairs", 4, this.#textures.pairs);
      program.texture("uClear", 5, this.#textures.clear);
    };

    // The land: a grid of corners that takes its heights from a texture.
    bind(this.#land);
    const step = eye.scale < 6 ? 2 : 1;
    const left = Math.floor(bounds.left / step) * step - 2 * step;
    const top = Math.floor(bounds.top / step) * step - 2 * step;
    const columns = Math.ceil((bounds.right - left) / step) + 4;
    // Mountains just below the window still reach into it.
    const rows = Math.ceil((bounds.bottom + 16 * eye.rise - top) / step) + 3;
    this.#land.set("uOrigin", left, top);
    this.#land.set("uStep", step);
    this.#land.set("uTexels", eye.scale < 6 ? 2 : eye.scale < 24 ? 4 : 8);
    this.#drawGrid(columns, rows);

    bind(this.#thing);
    gl.bindVertexArray(this.#shapes);
    const set = this.#thing;
    set.set("uGrow", 1);
    const lying = (model: string) => LYING.has(model);
    set.set("uGrow", eye.scale < FAR ? 1.5 : 1);
    for (const batch of this.#squaresIn(bounds, (square) => this.#ways.get(square))) this.#drawBatch(batch, USE.lie, lying, GROUND_ORDER);
    set.set("uGrow", 1);
    this.#drawBatch(this.#townBatch, USE.lie, lying, GROUND_ORDER);
    const near = eye.scale > 5;
    // Far out, fewer and larger trees give the same green.
    const full = Math.min(1, Math.max(0.2, eye.scale / 15));
    const grow = Math.min(1.7, Math.max(1, 1 / Math.sqrt(full)));
    const share = picture.bare ? full * 0.14 : full;
    const standing = (model: string) => !LYING.has(model);
    const dark = (model: string) => standing(model) && !NO_SHADOW.has(model);
    if (near) {
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-1, -2);
      set.set("uLeafy", 0);
      this.#drawBatch(this.#townBatch, USE.shadow, dark);
      this.#drawBatch(this.#propBatch, USE.shadow, dark);
      set.set("uGrow", grow);
      for (const batch of plants) this.#drawBatch(batch, USE.plantShadow, () => true, [], share);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    set.set("uGrow", grow);
    for (const [leafy, wanted] of [[1, (model: string) => LEAFY.has(model)], [0, (model: string) => !LEAFY.has(model)]] as const) {
      set.set("uLeafy", leafy);
      for (const batch of plants) this.#drawBatch(batch, USE.plant, wanted, [], share);
    }
    set.set("uGrow", far ? 1 : Math.min(1.5, Math.max(1, 12 / eye.scale)));
    this.#drawBatch(this.#townBatch, USE.stand, standing);
    set.set("uGrow", Math.min(2.2, Math.max(1, 13 / eye.scale)));
    this.#drawBatch(this.#propBatch, USE.stand, standing);

    // Blow it up onto the canvas.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const corner = canvas.height - low.height * pixel;
    gl.viewport(0, corner, low.width * pixel, low.height * pixel);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.#last.handle);
    this.#last.set("uPixel", pixel);
    this.#last.set("uCorner", 0, corner);
    this.#last.set("uAway", eye.away);
    this.#last.set("uInk", (eye.scale > 12 ? 0.62 : far ? 0.34 : 0.5) * eye.rise, (eye.scale > 12 ? 0.42 : 0.28) * eye.rise);
    this.#last.texture("uColor", 0, this.#target.color!);
    this.#last.texture("uDepth", 1, this.#target.depth!);
    gl.bindVertexArray(this.#empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    for (let slot = 5; slot >= 0; slot--) {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
  }

  #drawGrid(columns: number, rows: number): void {
    const gl = this.#gl;
    const wide = Math.ceil(columns / 64) * 64;
    const grid = this.#grid;
    gl.bindVertexArray(this.#empty);
    if (grid.columns !== wide || grid.rows < rows) {
      grid.buffer ??= gl.createBuffer();
      grid.columns = wide;
      grid.rows = rows + 32;
      const index = new Uint32Array((wide - 1) * (grid.rows - 1) * 6);
      let at = 0;
      for (let y = 0; y + 1 < grid.rows; y++) {
        for (let x = 0; x + 1 < wide; x++) {
          const a = y * wide + x;
          // The cut changes direction from cell to cell, so slopes do not all lean one way.
          if ((x + y) & 1) index.set([a, a + 1, a + wide, a + 1, a + wide + 1, a + wide], at);
          else index.set([a, a + 1, a + wide + 1, a, a + wide + 1, a + wide], at);
          at += 6;
        }
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grid.buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.DYNAMIC_DRAW);
    } else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grid.buffer);
    this.#land.whole("uColumns", wide);
    gl.drawElements(gl.TRIANGLES, (wide - 1) * (rows - 1) * 6, gl.UNSIGNED_INT, 0);
  }

  #drawBatch(batch: Batch, use: number, wanted: (model: string) => boolean, order: readonly string[] = [], share = 1): void {
    const gl = this.#gl;
    const ranges = batch.ranges.filter(({ model }) => wanted(model));
    if (ranges.length === 0) return;
    if (order.length > 0) ranges.sort((a, b) => order.indexOf(a.model) - order.indexOf(b.model));
    this.#thing.whole("uUse", use);
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
    for (const { model, first, count } of ranges) {
      const mesh = this.#meshes.get(model);
      const some = Math.ceil(count * share);
      if (!mesh || some === 0) continue;
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, THING * 4, first * THING * 4);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, THING * 4, first * THING * 4 + 16);
      gl.drawArraysInstanced(gl.TRIANGLES, mesh.first, mesh.count, some);
    }
  }

  /** What `get` has for every square of the map that can be seen. */
  #squaresIn(
    bounds: { left: number; top: number; right: number; bottom: number },
    get: (square: number, left: number, top: number) => Batch | undefined,
  ): Batch[] {
    const { width, height } = this.#cells;
    const across = Math.ceil(width / SQUARE);
    const found: Batch[] = [];
    for (let y = Math.max(0, Math.floor((bounds.top - 2) / SQUARE)); y * SQUARE < Math.min(height, bounds.bottom + 14); y++) {
      for (let x = Math.max(0, Math.floor((bounds.left - 2) / SQUARE)); x * SQUARE < Math.min(width, bounds.right + 2); x++) {
        const batch = get(y * across + x, x * SQUARE, y * SQUARE);
        if (batch) found.push(batch);
      }
    }
    return found;
  }

  // ---- Graphics card ----

  #upload(batch: Batch, things: Things, usage: number): void {
    const gl = this.#gl;
    let total = 0;
    for (const list of things.values()) total += list.length;
    const data = new Float32Array(total);
    batch.ranges = [];
    let at = 0;
    for (const [model, list] of things) {
      data.set(list, at);
      batch.ranges.push({ model, first: at / THING, count: list.length / THING });
      at += list.length;
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, batch.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  }

  #addMesh(name: string, mesh: Mesh): void {
    this.#meshes.set(name, { first: this.#corners, count: mesh.corners });
    this.#packed.push({ at: this.#corners, data: mesh.pack() });
    this.#corners += mesh.corners;
  }

  /** Throws away all shapes that depend on a style. */
  #forgetStyles(): void {
    const gl = this.#gl;
    const keep: [string, ArrayBuffer][] = [];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#shapeBuffer);
    for (const [name, { first, count }] of this.#meshes) {
      if (name.includes("/")) continue;
      const data = new Uint8Array(count * CORNER_BYTES);
      const waiting = this.#packed.find(({ at }) => at === first);
      if (waiting) data.set(new Uint8Array(waiting.data));
      else gl.getBufferSubData(gl.ARRAY_BUFFER, first * CORNER_BYTES, data);
      keep.push([name, data.buffer]);
    }
    this.#meshes.clear();
    this.#packed.length = 0;
    this.#corners = this.#room = 0;
    for (const [name, data] of keep) {
      const count = data.byteLength / CORNER_BYTES;
      this.#meshes.set(name, { first: this.#corners, count });
      this.#packed.push({ at: this.#corners, data });
      this.#corners += count;
    }
  }

  /** Sends new shapes to the graphics card. The buffer doubles when it is full. */
  #uploadMeshes(): void {
    const gl = this.#gl;
    gl.bindVertexArray(this.#shapes);
    if (this.#corners > this.#room) {
      const before = this.#room;
      const old = this.#shapeBuffer;
      this.#room = Math.max(this.#corners, 1 << 16, before * 2);
      this.#shapeBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#shapeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.#room * CORNER_BYTES, gl.STATIC_DRAW);
      if (before > 0) {
        gl.bindBuffer(gl.COPY_READ_BUFFER, old);
        gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.ARRAY_BUFFER, 0, 0, before * CORNER_BYTES);
        gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      }
      gl.deleteBuffer(old);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, CORNER_BYTES, 0);
      gl.vertexAttribPointer(1, 3, gl.BYTE, true, CORNER_BYTES, 12);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, CORNER_BYTES, 16);
      for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i);
      for (const i of [3, 4]) gl.vertexAttribDivisor(i, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#shapeBuffer);
    for (const { at, data } of this.#packed) gl.bufferSubData(gl.ARRAY_BUFFER, at * CORNER_BYTES, data);
    this.#packed.length = 0;
    gl.bindVertexArray(null);
  }

  #resize(width: number, height: number): void {
    const target = this.#target;
    if (target.width === width && target.height === height) return;
    const gl = this.#gl;
    if (target.color) gl.deleteTexture(target.color);
    if (target.depth) gl.deleteTexture(target.depth);
    target.frame ??= gl.createFramebuffer();
    target.color = this.#texture(gl.RGBA8, width, height, gl.RGBA, gl.UNSIGNED_BYTE, null);
    target.depth = this.#texture(gl.DEPTH_COMPONENT24, width, height, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.color, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, target.depth, 0);
    target.width = width;
    target.height = height;
  }

  /** The flat map leaves its own settings for uploads behind. */
  #unpack(): void {
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const slot of [0, 1, 2, 3, 4, 5]) gl.bindSampler(slot, null);
  }

  #texture(inner: number, width: number, height: number, format: number, type: number, data: ArrayBufferView<ArrayBuffer> | null): WebGLTexture {
    const gl = this.#gl;
    this.#unpack();
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, width, height, 0, format, type, data);
    for (const which of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, which, gl.NEAREST);
    for (const which of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, which, gl.CLAMP_TO_EDGE);
    return texture;
  }
}

/** A shader pair and its settings. */
class Program {
  readonly handle: WebGLProgram;
  readonly #gl: WebGL2RenderingContext;
  readonly #places = new Map<string, WebGLUniformLocation | null>();

  constructor(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
    this.#gl = gl;
    this.handle = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`The 3D map could not start: ${gl.getShaderInfoLog(shader)}`);
      gl.attachShader(this.handle, shader);
    }
    gl.linkProgram(this.handle);
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS)) throw new Error(`The 3D map could not start: ${gl.getProgramInfoLog(this.handle)}`);
  }

  #place(name: string): WebGLUniformLocation | null {
    let place = this.#places.get(name);
    if (place === undefined) this.#places.set(name, (place = this.#gl.getUniformLocation(this.handle, name)));
    return place;
  }

  set(name: string, ...values: number[]): void {
    const place = this.#place(name);
    const gl = this.#gl;
    if (values.length === 1) gl.uniform1f(place, values[0]!);
    else if (values.length === 2) gl.uniform2f(place, values[0]!, values[1]!);
    else if (values.length === 3) gl.uniform3f(place, values[0]!, values[1]!, values[2]!);
    else gl.uniform4f(place, values[0]!, values[1]!, values[2]!, values[3]!);
  }

  whole(name: string, value: number): void {
    this.#gl.uniform1i(this.#place(name), value);
  }

  texture(name: string, slot: number, texture: WebGLTexture): void {
    const place = this.#place(name);
    if (!place) return;
    const gl = this.#gl;
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.bindSampler(slot, null);
    gl.uniform1i(place, slot);
  }
}
