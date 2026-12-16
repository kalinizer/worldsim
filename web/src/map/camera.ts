export const ZOOMS = [1, 2, 4, 8] as const;
export type Zoom = (typeof ZOOMS)[number];

export interface Point {
  x: number;
  y: number;
}

/** Where the map sits on screen. Screen positions are real device pixels. */
export class Camera {
  zoom: Zoom = 2;
  /** Map position shown in the middle of the view, in cells. */
  center: Point;
  readonly map: { readonly width: number; readonly height: number };
  #view = { width: 1, height: 1 };

  constructor(width: number, height: number) {
    this.map = { width, height };
    this.center = { x: width / 2, y: height / 2 };
  }

  resize(width: number, height: number): void {
    this.#view = { width, height };
    this.#clamp();
  }

  /** Screen position of the map's top left corner, always a whole pixel. */
  get offset(): Point {
    return {
      x: Math.round(this.#view.width / 2 - this.center.x * this.zoom),
      y: Math.round(this.#view.height / 2 - this.center.y * this.zoom),
    };
  }

  toMap(screen: Point): Point {
    const { x, y } = this.offset;
    return { x: (screen.x - x) / this.zoom, y: (screen.y - y) / this.zoom };
  }

  toScreen(map: Point): Point {
    const { x, y } = this.offset;
    return { x: x + map.x * this.zoom, y: y + map.y * this.zoom };
  }

  pan(dx: number, dy: number): void {
    this.center = { x: this.center.x - dx / this.zoom, y: this.center.y - dy / this.zoom };
    this.#clamp();
  }

  lookAt(map: Point): void {
    this.center = { ...map };
    this.#clamp();
  }

  /** Moves one zoom level in or out, keeping the map under `anchor` in place. */
  step(direction: 1 | -1, anchor?: Point): boolean {
    const next = ZOOMS[ZOOMS.indexOf(this.zoom) + direction];
    if (!next) return false;
    const at = anchor ?? { x: this.#view.width / 2, y: this.#view.height / 2 };
    const held = this.toMap(at);
    this.zoom = next;
    this.center = {
      x: held.x + (this.#view.width / 2 - at.x) / next,
      y: held.y + (this.#view.height / 2 - at.y) / next,
    };
    this.#clamp();
    return true;
  }

  /** Shows the whole map, or as much as fits. Small windows start at 1x. */
  reset(): void {
    this.zoom = this.#view.width >= this.map.width * 1.3 ? 2 : 1;
    this.center = { x: this.map.width / 2, y: this.map.height / 2 };
    this.#clamp();
  }

  /** Keeps the map covering the view, or centered when it is smaller than the view. */
  #clamp(): void {
    const fit = (value: number, map: number, view: number) => {
      const half = view / this.zoom / 2;
      return half * 2 >= map ? map / 2 : Math.min(Math.max(value, half), map - half);
    };
    this.center = {
      x: fit(this.center.x, this.map.width, this.#view.width),
      y: fit(this.center.y, this.map.height, this.#view.height),
    };
  }
}
