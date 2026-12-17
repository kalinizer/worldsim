import { across, wrap } from "./round";

export const ZOOMS = [1, 2, 4, 8] as const;
/** With the land in 3D there are closer looks. */
export const DEEP_ZOOMS = [1, 2, 4, 8, 16, 32, 64] as const;
/** Up to this zoom the map is flat. */
export const FLAT = 2;

/** Half of the angle the view spans from top to bottom. */
const HALF_VIEW = (15 * Math.PI) / 180;
/** How far the view leans back at 2x, 4x, 8x and so on, in degrees. */
const LEAN = [0, 36, 46, 52, 56, 58] as const;
const GLIDE_MS = 120;

export interface Point {
  x: number;
  y: number;
}

/** The height of the land in cells. */
export interface Ground {
  at(x: number, y: number): number;
  swell(x: number, y: number): number;
}

/** What the 3D view needs to know about the camera. */
export interface Eye {
  /** The spot it looks at. */
  x: number;
  y: number;
  z: number;
  /** Cells from the eye to that spot. */
  away: number;
  sin: number;
  cos: number;
  /** Screen pixels per cell at that spot. */
  scale: number;
  /** How much the hills stick out: 0 is flat, 1 is full. */
  rise: number;
}

/** Where the map sits on screen. Screen positions are real device pixels. */
export class Camera {
  /** The zoom the user asked for. */
  zoom: number = 2;
  /** Map position shown in the middle of the view, in cells. The map repeats without end to the east and west,
   * and x always lies on the first copy. */
  center: Point;
  readonly map: { readonly width: number; readonly height: number };
  #view = { width: 1, height: 1 };
  #ground: Ground | null = null;
  /** What the glide has reached. Only differs from `zoom` in 3D. */
  #scale = 2;
  #hold: { map: Point; at: Point } | null = null;

  constructor(width: number, height: number) {
    this.map = { width, height };
    this.center = { x: width / 2, y: height / 2 };
  }

  /** Land to look at in 3D, or null to stay flat. */
  set ground(ground: Ground | null) {
    this.#ground = ground;
    if (!ground) this.zoom = Math.min(this.zoom, ZOOMS.at(-1)!);
    this.#scale = this.zoom;
    this.#hold = null;
    this.#clamp();
  }

  /** True while the map is drawn in 3D. */
  get deep(): boolean {
    return this.#ground !== null && (this.zoom > FLAT || this.#scale > FLAT);
  }

  /** Screen pixels per cell in the middle of the view. */
  get scale(): number {
    return this.deep ? this.#scale : this.zoom;
  }

  /** Back to the flat map at once. */
  flatten(): void {
    this.zoom = Math.min(this.zoom, FLAT);
    this.#scale = this.zoom;
    this.#hold = null;
    this.#clamp();
  }

  resize(width: number, height: number): void {
    this.#view = { width, height };
    this.#clamp();
  }

  /** Screen position of the top left corner of the map's first copy on the flat map, always a whole pixel. */
  get offset(): Point {
    return {
      x: Math.round(this.#view.width / 2 - this.center.x * this.zoom),
      y: Math.round(this.#view.height / 2 - this.center.y * this.zoom),
    };
  }

  get eye(): Eye {
    const scale = this.#scale;
    const step = Math.min(LEAN.length - 1.001, Math.max(0, Math.log2(scale) - 1));
    const low = Math.floor(step);
    const lean = ((LEAN[low]! + (LEAN[low + 1]! - LEAN[low]!) * (step - low)) * Math.PI) / 180;
    const t = Math.min(1, step);
    const rise = t * t * (3 - 2 * t);
    const { x, y } = this.center;
    const away = this.#view.height / 2 / Math.tan(HALF_VIEW) / scale;
    return { x, y, z: rise * (this.#ground?.swell(x, y) ?? 0), away, sin: Math.sin(lean), cos: Math.cos(lean), scale, rise };
  }

  /** Where every copy of the flat map starts on screen, as far as `margin` pixels of it can be seen. */
  copies(margin = 0): number[] {
    const round = this.map.width * this.zoom;
    const found: number[] = [];
    for (let x = this.offset.x - Math.ceil((this.offset.x + margin) / round) * round; x < this.#view.width + margin; x += round) {
      if (x + round > -margin) found.push(x + 0);
    }
    return found;
  }

  /** The copy of an x that is closest to the middle of the view. It may lie beyond the edge of the map. */
  nearest(x: number): number {
    return this.center.x + across(this.center.x, x, this.map.width);
  }

  toMap(screen: Point): Point {
    const { x, y } = this.#under(screen);
    return { x: wrap(x, this.map.width), y };
  }

  /** The spot under a screen position, on whichever copy of the map that is. */
  #under(screen: Point): Point {
    if (this.deep) return this.#castRay(screen);
    const { x, y } = this.offset;
    return { x: (screen.x - x) / this.zoom, y: (screen.y - y) / this.zoom };
  }

  /** `lift` is the height above the land, in cells. */
  toScreen(map: Point, lift = 0): Point {
    if (!this.deep) {
      const { x, y } = this.offset;
      return { x: x + this.nearest(map.x) * this.zoom, y: y + map.y * this.zoom };
    }
    const eye = this.eye;
    const z = this.#ground!.at(map.x, map.y) * eye.rise + lift - eye.z;
    const back = map.y - eye.y;
    const depth = Math.max(0.01, eye.away - back * eye.sin - z * eye.cos);
    const size = (eye.away / depth) * eye.scale;
    return {
      x: this.#view.width / 2 + across(eye.x, map.x, this.map.width) * size,
      y: this.#view.height / 2 + (back * eye.cos - z * eye.sin) * size,
    };
  }

  /** The part of the map that can be seen, in cells. Left and right may lie beyond the edge. */
  get bounds(): { left: number; top: number; right: number; bottom: number } {
    const { width, height } = this.#view;
    const corners = [[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) =>
      this.deep ? this.#onPlane({ x: x!, y: y! }, 0) : this.#under({ x: x!, y: y! }),
    );
    const xs = corners.map((corner) => corner.x);
    const ys = corners.map((corner) => corner.y);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }

  pan(dx: number, dy: number): void {
    this.#hold = null;
    const { cos } = this.deep ? this.eye : { cos: 1 };
    this.center = { x: this.center.x - dx / this.scale, y: this.center.y - dy / this.scale / cos };
    this.#clamp();
  }

  lookAt(map: Point): void {
    this.#hold = null;
    this.center = { ...map };
    this.#clamp();
  }

  /** Moves one zoom level in or out, keeping the map under `anchor` in place. */
  step(direction: 1 | -1, anchor?: Point): boolean {
    const levels: readonly number[] = this.#ground ? DEEP_ZOOMS : ZOOMS;
    const next = levels[levels.indexOf(this.zoom) + direction];
    if (!next) return false;
    const at = anchor ?? { x: this.#view.width / 2, y: this.#view.height / 2 };
    const held = this.#under(at);
    const wasDeep = this.deep;
    this.zoom = next;
    if (this.#ground && (wasDeep || next > FLAT)) {
      this.#hold = { map: held, at };
      return true;
    }
    this.#scale = next;
    this.center = {
      x: held.x + (this.#view.width / 2 - at.x) / next,
      y: held.y + (this.#view.height / 2 - at.y) / next,
    };
    this.#clamp();
    return true;
  }

  /** Moves the 3D view toward the zoom that was asked for. False once it is there. */
  glide(ms: number): boolean {
    if (!this.#ground || this.#scale === this.zoom) return false;
    const goal = Math.max(FLAT, this.zoom);
    const part = 1 - Math.exp(-ms / GLIDE_MS);
    const next = Math.exp(Math.log(this.#scale) + (Math.log(goal) - Math.log(this.#scale)) * part);
    const there = Math.abs(Math.log(next / goal)) < 0.004;
    this.#scale = there ? goal : next;
    if (this.#hold) {
      // The land under the pointer stays there. Two rounds are enough, because the steps are small.
      for (let round = 0; round < 2; round++) {
        const now = this.#under(this.#hold.at);
        this.center = { x: this.center.x + across(now.x, this.#hold.map.x, this.map.width), y: this.center.y + this.#hold.map.y - now.y };
        this.#clamp();
      }
    }
    if (there) {
      this.#scale = this.zoom;
      this.#hold = null;
      this.#clamp();
    }
    return !there;
  }

  /** Shows the whole map, or as much as fits. Small windows start at 1x. */
  reset(): void {
    this.zoom = this.#view.width >= this.map.width * 1.3 ? 2 : 1;
    this.#scale = this.zoom;
    this.#hold = null;
    this.center = { x: this.map.width / 2, y: this.map.height / 2 };
    this.#clamp();
  }

  #ray(screen: Point) {
    const eye = this.eye;
    const right = (screen.x - this.#view.width / 2) / (eye.scale * eye.away);
    const up = (this.#view.height / 2 - screen.y) / (eye.scale * eye.away);
    return {
      from: { x: eye.x, y: eye.y + eye.away * eye.sin, z: eye.z + eye.away * eye.cos },
      way: { x: right, y: -eye.sin - up * eye.cos, z: -eye.cos + up * eye.sin },
      rise: eye.rise,
    };
  }

  #onPlane(screen: Point, z: number): Point {
    const { from, way } = this.#ray(screen);
    const steps = (z - from.z) / Math.min(-0.05, way.z);
    return { x: from.x + way.x * steps, y: from.y + way.y * steps };
  }

  /** The land a screen position points at: walks along the line of sight until it is below ground. */
  #castRay(screen: Point): Point {
    const { from, way, rise } = this.#ray(screen);
    const down = Math.min(-0.05, way.z);
    const high = 24 * rise;
    let above = Math.max(0, (high - from.z) / down);
    const end = -from.z / down;
    const buried = (s: number) => from.z + way.z * s < this.#ground!.at(from.x + way.x * s, from.y + way.y * s) * rise;
    const stride = (end - above) / 96;
    let below = end;
    for (let i = 1; i <= 96 && stride > 0; i++) {
      const s = above + stride;
      if (buried(s)) {
        below = s;
        break;
      }
      above = s;
    }
    for (let i = 0; i < 8; i++) {
      const middle = (above + below) / 2;
      if (buried(middle)) below = middle;
      else above = middle;
    }
    return { x: from.x + way.x * below, y: from.y + way.y * below };
  }

  /** Keeps the map from the top to the bottom of the view, or centered when it is lower than the view.
   * To the east and west it has no end. */
  #clamp(): void {
    const scale = this.scale;
    const fit = (value: number, map: number, view: number) => {
      const half = view / scale / 2;
      return half * 2 >= map ? map / 2 : Math.min(Math.max(value, half), map - half);
    };
    this.center = {
      x: wrap(this.center.x, this.map.width),
      y: fit(this.center.y, this.map.height, this.#view.height),
    };
  }
}
