import type { Point } from "./camera";
import { Program, plainUploads, textureOf } from "./deep/program";
import { scatter } from "./deep/heights";
import { MOST_TILT, fromBall, latOf, lonOf, toBall, turnBetween, type Ball } from "./globe-math";
import { COAST_FOAM, LATER, PAPER, rgb } from "./palette";

/** One slow turn in this many seconds, when nobody touches it. */
const TURN_S = 150;
/** After a touch the globe rests this long. */
const REST_MS = 9000;
/** Size of the globe against the shorter side of the window. */
const SHARE = 0.4;
const GROW_MS = 450;

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(corner * 4.0 - 1.0, 0.0, 1.0);
}`;

const hue = (hex: string) => `vec3(${rgb(hex).map((part) => (part / 255).toFixed(4)).join(", ")})`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uMap;    // the flat map
uniform sampler2D uLand;   // red: height, green: 1 on water
uniform sampler2D uLights; // towns with electric light
uniform vec2 uMiddle;
uniform float uRadius;
uniform float uGrain;
uniform vec2 uSpin;
uniform float uTime;
uniform float uClouds;
uniform vec3 uMoon;        // x and y in radii, z in front or behind
out vec4 color;

const vec3 SPACE = ${hue(LATER.space)};
const vec3 NIGHT = ${hue(LATER.night)};
const vec3 AIR = ${hue(LATER.glass)};
const vec3 FOAM = ${hue(COAST_FOAM)};
const vec3 STAR = ${hue(PAPER)};
const vec3 LAMP = ${hue(LATER.light)};
const vec3 MOON = ${hue(LATER.moon)};
const vec3 SUN = normalize(vec3(-0.62, 0.42, 0.66));

float hash(ivec3 p) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(p.z) * 2147483647u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 0xffffu) / 65535.0;
}

float noise(vec3 p) {
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 low = vec4(hash(i), hash(i + ivec3(1, 0, 0)), hash(i + ivec3(0, 1, 0)), hash(i + ivec3(1, 1, 0)));
  vec4 high = vec4(hash(i + ivec3(0, 0, 1)), hash(i + ivec3(1, 0, 1)), hash(i + ivec3(0, 1, 1)), hash(i + ivec3(1, 1, 1)));
  vec4 a = mix(low, high, f.z);
  vec2 b = mix(a.xy, a.zw, f.y);
  return mix(b.x, b.y, f.x);
}

const int DITHER[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);

float cloud(vec3 spot) {
  float turn = uTime * 0.008;
  vec3 p = vec3(spot.x * cos(turn) - spot.z * sin(turn), spot.y * 1.9, spot.x * sin(turn) + spot.z * cos(turn)) * 4.2 + 11.0;
  float bend = noise(p * 0.8 + 5.0);
  return noise(p + bend * 1.6) * 0.62 + noise(p * 3.1 + bend) * 0.38;
}

void main() {
  ivec2 block = ivec2(floor(gl_FragCoord.xy / uGrain));
  vec2 p = ((vec2(block) + 0.5) * uGrain - uMiddle) / uRadius;
  float grain = (float(DITHER[(block.x & 3) + (block.y & 3) * 4]) + 0.5) / 16.0;
  float r = length(p);

  // The moon, in front of everything or behind the globe.
  vec2 m = (p - uMoon.xy) / 0.085;
  if (dot(m, m) < 1.0 && (uMoon.z > 0.0 || r > 1.0)) {
    vec3 n = vec3(m, sqrt(1.0 - dot(m, m)));
    float lit = dot(n, SUN) + (grain - 0.5) * 0.25;
    float spots = noise(n * 3.0 + 40.0) > 0.58 ? 0.82 : 1.0;
    color = vec4(mix(SPACE, MOON, lit > 0.45 ? 1.0 : lit > 0.1 ? 0.72 : 0.22) * spots, 1.0);
    return;
  }

  if (r >= 1.0) {
    vec3 sky = SPACE;
    float star = hash(ivec3(block, 7));
    float twinkle = 0.75 + 0.25 * sin(uTime * 1.3 + star * 9000.0);
    if (star > 0.9988) sky = mix(SPACE, STAR, twinkle);
    else if (star > 0.9962) sky = mix(SPACE, STAR, 0.34);
    // Air glows around the side the sun shines on.
    float glow = (1.0 - (r - 1.0) / 0.055) * clamp(dot(normalize(p), SUN.xy) * 0.75 + 0.5, 0.06, 1.0);
    if (glow > grain * 0.9 + 0.08) sky = mix(NIGHT, AIR, glow > 0.62 ? 0.75 : 0.42);
    color = vec4(sky, 1.0);
    return;
  }

  vec3 n = vec3(p, sqrt(1.0 - r * r));
  float s = sin(uSpin.y), c = cos(uSpin.y);
  vec3 w = vec3(n.x, n.y * c + n.z * s, n.z * c - n.y * s);
  vec3 sun = vec3(SUN.x, SUN.y * c + SUN.z * s, SUN.z * c - SUN.y * s);
  float lon = uSpin.x + atan(w.x, w.z);
  ivec2 size = textureSize(uMap, 0);
  vec2 uv = vec2(fract(lon / 6.2831853), 0.5 - asin(clamp(w.y, -1.0, 1.0)) / 3.1415927);
  ivec2 cell = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);
  color = vec4(texelFetch(uMap, cell, 0).rgb, 1.0);
  vec2 land = texelFetch(uLand, cell, 0).rg;

  // Mountains catch the light. Near the poles the cells are too narrow for that.
  vec3 east = normalize(vec3(w.z, 0.0, -w.x) + vec3(1e-5, 0.0, 0.0));
  vec3 north = cross(w, east);
  vec3 up = w;
  if (land.g < 0.5) {
    int wrap = size.x - 1;
    float across = texelFetch(uLand, ivec2((cell.x + 1) % size.x, cell.y), 0).r - texelFetch(uLand, ivec2((cell.x + wrap) % size.x, cell.y), 0).r;
    float along = texelFetch(uLand, ivec2(cell.x, max(0, cell.y - 1)), 0).r - texelFetch(uLand, ivec2(cell.x, min(size.y - 1, cell.y + 1)), 0).r;
    up = normalize(w - 5.0 * (across * east * length(w.xz) + along * north));
  }
  float day = dot(w, sun);
  float light = dot(up, sun) + (grain - 0.5) * 0.16;
  float shade = light > 0.62 ? 1.06 : light > 0.34 ? 0.94 : light > 0.14 ? 0.78 : light > -0.03 ? 0.58 : 0.36;
  vec3 at = color.rgb * shade;
  float glint = dot(reflect(-sun, w), vec3(0.0, s, c));
  if (land.g > 0.5 && glint > 0.955 + grain * 0.04) at = mix(at, FOAM, 0.5);
  float dark = day + (grain - 0.5) * 0.14;
  if (dark < -0.03) at = mix(at, NIGHT, 0.45);

  // Clouds and their shadows.
  if (uClouds > 0.0) {
    vec3 fixedSpot = vec3(sin(lon) * length(w.xz), w.y, cos(lon) * length(w.xz));
    float thick = cloud(fixedSpot) + (grain - 0.5) * 0.035;
    if (thick > 0.69) at = mix(at, STAR * (dark < -0.03 ? 0.3 : thick > 0.725 ? shade : shade * 0.88), 0.82);
    else if (cloud(fixedSpot + vec3(0.012, -0.02, 0.0)) > 0.7) at *= 0.82;
  }

  float lamps = texelFetch(uLights, cell, 0).r;
  if (dark < 0.02 && lamps > 0.0) at = mix(at, LAMP, lamps);

  // The air at the rim.
  float rim = smoothstep(0.8, 1.0, r) * clamp(day + 0.45, 0.0, 1.0);
  if (rim > grain) at = mix(at, AIR, 0.42);
  color = vec4(at, 1.0);
}`;

/** A town as seen from space. */
export interface Lamp {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface Scene {
  map: WebGLTexture;
  lamps: readonly Lamp[];
  time: number;
  clouds: boolean;
  /** Screen pixels per CSS pixel. */
  density: number;
}

/** The world as a ball: the flat map, wrapped around it. It turns by itself until someone takes hold of it.
 * Shares the canvas with Pixi, so the caller has to reset Pixi's state after `draw`. */
export class Globe {
  readonly #gl: WebGL2RenderingContext;
  readonly #size: { readonly width: number; readonly height: number };
  readonly #land: Uint8Array;
  #view = { width: 1, height: 1 };
  #made: { program: Program; empty: WebGLVertexArrayObject; land: WebGLTexture; lights: WebGLTexture } | null = null;
  readonly #lights: Uint8Array;
  #lightKey = "";
  #lon = 0;
  #lat = 0.3;
  #goal: { lon: number; lat: number } | null = null;
  #push = { lon: 0, lat: 0 };
  #held = false;
  #touched = -REST_MS;
  #opened = 0;
  #last = 0;

  constructor(gl: WebGL2RenderingContext, size: { readonly width: number; readonly height: number }, elevation: Uint8Array, biome: Uint8Array) {
    this.#gl = gl;
    this.#size = size;
    this.#land = new Uint8Array(elevation.length * 2);
    for (let i = 0; i < elevation.length; i++) {
      this.#land[i * 2] = elevation[i]!;
      this.#land[i * 2 + 1] = biome[i]! < 2 ? 255 : 0;
    }
    this.#lights = new Uint8Array(elevation.length);
  }

  resize(width: number, height: number): void {
    this.#view = { width, height };
  }

  /** Starts with this spot in front. */
  open(spot: Point, now: number): void {
    this.#lon = lonOf(spot.x, this.#size);
    this.#lat = this.#tilt(latOf(spot.y, this.#size));
    this.#goal = null;
    this.#push = { lon: 0, lat: 0 };
    this.#opened = this.#last = now;
    this.#touched = now - REST_MS / 2;
  }

  /** The spot in front. */
  get center(): Point {
    const ball = this.#ball(1);
    return fromBall(ball, this.#size, ball)!;
  }

  turnTo(spot: Point, now: number): void {
    this.#goal = { lon: lonOf(spot.x, this.#size), lat: this.#tilt(latOf(spot.y, this.#size)) };
    this.#push = { lon: 0, lat: 0 };
    this.#touched = now;
  }

  hold(on: boolean, now: number): void {
    this.#held = on;
    this.#touched = now;
    if (on) {
      this.#goal = null;
      this.#push = { lon: 0, lat: 0 };
    }
  }

  drag(dx: number, dy: number): void {
    const { radius } = this.#ball(1);
    const [lon, lat] = [-dx / radius / Math.max(0.4, Math.cos(this.#lat)), dy / radius];
    this.#lon += lon;
    this.#lat = this.#tilt(this.#lat + lat);
    this.#push = { lon: this.#push.lon * 0.5 + lon * 0.5, lat: this.#push.lat * 0.5 + lat * 0.5 };
  }

  at(screen: Point): Point | null {
    return fromBall(this.#ball(1), this.#size, screen);
  }

  /** Screen pixels per cell in the middle of the ball. */
  get scale(): number {
    return (this.#ball(1).radius * 2 * Math.PI) / this.#size.width;
  }

  toScreen(spot: Point, lift = 0): Point & { front: number } {
    return toBall(this.#ball(1), this.#size, spot, lift);
  }

  /** Moves the globe on. False when it stands still. */
  step(now: number, still: boolean): boolean {
    const ms = Math.min(60, now - this.#last);
    this.#last = now;
    if (still) {
      if (this.#goal) [this.#lon, this.#lat] = [this.#goal.lon, this.#goal.lat];
      this.#goal = null;
      return false;
    }
    if (this.#goal) {
      const part = 1 - Math.exp(-ms / 160);
      const [lon, lat] = [turnBetween(this.#lon, this.#goal.lon), this.#goal.lat - this.#lat];
      this.#lon += lon * part;
      this.#lat += lat * part;
      if (Math.abs(lon) + Math.abs(lat) < 0.002) this.#goal = null;
    } else if (!this.#held) {
      // It rolls on for a moment after a push.
      const fade = Math.exp(-ms / 260);
      this.#push = { lon: this.#push.lon * fade, lat: this.#push.lat * fade };
      this.#lon += this.#push.lon;
      this.#lat = this.#tilt(this.#lat + this.#push.lat);
      const rested = Math.min(1, Math.max(0, (now - this.#touched - REST_MS) / 2500));
      this.#lon += (rested * ms * 2 * Math.PI) / (TURN_S * 1000);
    }
    this.#lon %= 2 * Math.PI;
    return true;
  }

  draw(scene: Scene, still: boolean): void {
    const gl = this.#gl;
    this.#made ??= this.#make();
    const { program, empty, land, lights } = this.#made;
    const key = scene.lamps.map((lamp) => `${lamp.id}.${lamp.size}`).join();
    if (key !== this.#lightKey) {
      this.#lightKey = key;
      this.#paintLights(scene.lamps);
      plainUploads(gl);
      gl.bindTexture(gl.TEXTURE_2D, lights);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.#size.width, this.#size.height, gl.RED, gl.UNSIGNED_BYTE, this.#lights);
    }
    const grown = still ? 1 : 1 - (1 - Math.min(1, (this.#last - this.#opened) / GROW_MS)) ** 3;
    const ball = this.#ball(0.72 + 0.28 * grown);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.#view.width, this.#view.height);
    for (const off of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(off);
    gl.colorMask(true, true, true, true);
    gl.useProgram(program.handle);
    gl.bindVertexArray(empty);
    program.texture("uMap", 0, scene.map);
    program.texture("uLand", 1, land);
    program.texture("uLights", 2, lights);
    program.set("uMiddle", ball.x, this.#view.height - ball.y);
    program.set("uRadius", ball.radius);
    program.set("uGrain", 2 * Math.max(1, Math.round(scene.density)));
    program.set("uSpin", ball.lon, ball.lat);
    program.set("uTime", scene.time);
    program.set("uClouds", scene.clouds ? 1 : 0);
    const round = scene.time * 0.05 + 2.4;
    program.set("uMoon", Math.cos(round) * 1.55, Math.sin(round) * 0.34 + 0.22, Math.sin(round) < 0 ? 1 : -1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  readonly #tilt = (lat: number): number => Math.max(-MOST_TILT, Math.min(MOST_TILT, lat));

  #ball(size: number): Ball {
    const { width, height } = this.#view;
    return { x: width / 2, y: height * 0.49, radius: Math.min(width, height) * SHARE * size, lon: this.#lon, lat: this.#lat };
  }

  #make() {
    const gl = this.#gl;
    const { width, height } = this.#size;
    return {
      program: new Program(gl, VERTEX, FRAGMENT),
      empty: gl.createVertexArray(),
      land: textureOf(gl, gl.RG8, width, height, gl.RG, gl.UNSIGNED_BYTE, this.#land),
      lights: textureOf(gl, gl.R8, width, height, gl.RED, gl.UNSIGNED_BYTE, this.#lights),
    };
  }

  /** Every town is a bright middle in a loose cluster of lamps. */
  #paintLights(lamps: readonly Lamp[]): void {
    const { width, height } = this.#size;
    this.#lights.fill(0);
    for (const { id, x, y, size } of lamps) {
      const count = [2, 3, 5, 8, 10, 18, 26, 40][size] ?? 10;
      const reach = [1, 2, 2, 3, 3, 5, 6, 9][size] ?? 4;
      for (let i = 0; i < count; i++) {
        const turn = scatter(id * 7, i) * 2 * Math.PI;
        const far = i === 0 ? 0 : reach * scatter(id * 13, i) ** 1.6;
        const [cx, cy] = [Math.floor(x + Math.cos(turn) * far), Math.floor(y + Math.sin(turn) * far)];
        if (cx < 0 || cy < 0 || cx >= width || cy >= height || this.#land[(cy * width + cx) * 2 + 1]) continue;
        const cell = cy * width + cx;
        this.#lights[cell] = Math.max(this.#lights[cell]!, far < reach * 0.4 ? 255 : 150);
      }
    }
  }
}
