import { Application, BufferImageSource, Container, Sprite, Text, Texture } from "pixi.js";
import type { MapLabel } from "../contract";
import { Camera, type Point } from "./camera";
import { COAST_FOAM, LABEL_INK, OCEAN_DEEP } from "./palette";
import { paintTerrain, type TerrainLayers } from "./terrain";

/** Draws the map and handles panning and zooming. Redraws only when something changed. */
export class MapView {
  readonly camera: Camera;
  #app: Application;
  /** Everything measured in cells. Scaled by the zoom level. */
  #world = new Container();
  /** Text, measured in screen pixels so it stays the same size at every zoom. */
  #text = new Container();
  #labels: { text: Text; at: Point }[] = [];
  #scale = 1;
  #redraw = 0;

  static async create(parent: HTMLElement, layers: TerrainLayers, labels: MapLabel[]): Promise<MapView> {
    const app = new Application();
    await app.init({ background: OCEAN_DEEP, antialias: false, autoStart: false, resolution: 1, preference: "webgl" });
    app.canvas.id = "map";
    app.canvas.setAttribute("role", "img");
    app.canvas.setAttribute("aria-label", "World map");
    parent.prepend(app.canvas);
    return new MapView(app, layers, labels);
  }

  private constructor(app: Application, layers: TerrainLayers, labels: MapLabel[]) {
    this.#app = app;
    this.camera = new Camera(layers.width, layers.height);
    this.#world.addChild(new Sprite(pixelTexture(paintTerrain(layers), layers.width, layers.height)));
    app.stage.addChild(this.#world, this.#text);
    for (const label of labels) this.#addLabel(label);
    this.#listen();
    this.resize();
  }

  resize(): void {
    this.#scale = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(window.innerWidth * this.#scale));
    const height = Math.max(1, Math.round(window.innerHeight * this.#scale));
    this.#app.renderer.resize(width, height);
    this.camera.resize(width, height);
    for (const { text } of this.#labels) text.scale.set(this.#scale);
    this.changed();
  }

  zoomBy(direction: 1 | -1, anchor?: Point): void {
    if (this.camera.step(direction, anchor)) this.changed();
  }

  recenter(): void {
    this.camera.reset();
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
    const { x, y } = this.camera.offset;
    this.#world.position.set(x, y);
    this.#world.scale.set(this.camera.zoom);
    for (const { text, at } of this.#labels) {
      const spot = this.camera.toScreen(at);
      text.position.set(Math.round(spot.x), Math.round(spot.y));
    }
    this.#app.render();
    this.#app.canvas.dataset.zoom = String(this.camera.zoom);
  }

  #addLabel({ text, kind, x, y, angle }: MapLabel): void {
    const label = new Text({
      text,
      resolution: Math.max(2, window.devicePixelRatio || 1),
      style: {
        fontFamily: "EB Garamond",
        fontStyle: "italic",
        fontSize: kind === "sea" ? 20 : 17,
        letterSpacing: kind === "sea" ? 3 : 1,
        fill: kind === "sea" ? COAST_FOAM : LABEL_INK,
      },
    });
    label.anchor.set(0.5);
    label.angle = angle;
    label.alpha = 0.85;
    this.#labels.push({ text: label, at: { x, y } });
    this.#text.addChild(label);
  }

  /** Turns a mouse event into device pixels. */
  #at(event: MouseEvent): Point {
    return { x: event.clientX * this.#scale, y: event.clientY * this.#scale };
  }

  #listen(): void {
    const canvas = this.#app.canvas;
    let held: Point | null = null;
    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      held = this.#at(event);
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!held) return;
      const now = this.#at(event);
      this.camera.pan(now.x - held.x, now.y - held.y);
      held = now;
      this.changed();
    });
    for (const type of ["pointerup", "pointercancel"] as const) {
      canvas.addEventListener(type, () => {
        held = null;
        canvas.classList.remove("dragging");
      });
    }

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
function pixelTexture(pixels: Uint8ClampedArray<ArrayBuffer>, width: number, height: number): Texture {
  const source = new BufferImageSource({
    resource: new Uint8Array(pixels.buffer),
    width,
    height,
    format: "rgba8unorm",
    alphaMode: "no-premultiply-alpha",
    scaleMode: "nearest",
  });
  return new Texture({ source });
}
