/** 24 x 24 pixel portraits, made from an id. Palette colors plus earth-tone skin and hair only. */
export const SIZE = 24;

const INK = "#2A2620";
const PAPER = "#F3ECDD";
const STONE = "#8E8476";
const DARK = "#635C53";
const THATCH = "#DCC793";
const STEPPE = "#C6BA84";
const RUST = "#B5583A";
const BRICK = "#9A4F3C";
const STEEL = "#7E8C99";
const GLASS = "#9CC4D6";
const GOLD = "#FFD98A";
const BACK = "#3A3730";

/** Earth tones only. Skin is the mix of two of them, evenly chosen. */
const SKIN_BASE = [THATCH, STEPPE, RUST, STONE, DARK, BRICK];
const HAIR_TONES = [INK, DARK, BRICK, STEPPE, STONE, mix2(INK, BRICK, 0.4), mix2(DARK, RUST, 0.5)];
function mix2(a: string, b: string, t: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  const f = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, "0");
  return `#${f(1)}${f(3)}${f(5)}`;
}

export type Hat = "none" | "crown" | "helmet" | "hood" | "wig" | "tophat" | "cap" | "headset" | "space";
export type HairStyle = "short" | "long" | "bald" | "bun" | "wild" | "fringe";
export type Beard = "none" | "mustache" | "short" | "full";

export interface Face {
  shape: 0 | 1 | 2 | 3;
  skin: number;
  hair: number;
  style: HairStyle;
  beard: Beard;
  nose: number;
  eyes: number;
  brows: number;
  mouth: number;
  tone: number;
  flavor: number;
}

export function hash(a: number, b = 0): number {
  let h = (Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

const STYLES: HairStyle[] = ["short", "long", "bald", "bun", "wild", "fringe", "short", "fringe"];
const BEARDS: Beard[] = ["none", "none", "none", "mustache", "short", "full", "none", "mustache"];

/** What a face looks like from its own id alone. */
export function ownFace(id: number): Face {
  const h = hash(id, 1);
  const g = hash(id, 2);
  return {
    shape: (h & 3) as Face["shape"],
    skin: (h >>> 2) % 36,
    hair: (h >>> 8) % HAIR_TONES.length,
    style: STYLES[(h >>> 12) & 7]!,
    beard: BEARDS[(h >>> 15) & 7]!,
    nose: (h >>> 18) % 3,
    eyes: (h >>> 20) % 3,
    brows: (h >>> 22) % 3,
    mouth: (h >>> 24) % 3,
    tone: g % 7,
    flavor: (g >>> 4) % 4,
  };
}

/** A child takes some features from the parent: each one with an even chance. */
export function faceOf(id: number, parent: number): Face {
  const own = ownFace(id);
  if (!parent) return own;
  const from = ownFace(parent);
  const bits = hash(id, parent);
  const pick = <T>(a: T, b: T, bit: number): T => ((bits >>> bit) & 1 ? b : a);
  return {
    ...own,
    shape: pick(own.shape, from.shape, 0),
    skin: pick(own.skin, from.skin, 1),
    hair: pick(own.hair, from.hair, 2),
    nose: pick(own.nose, from.nose, 3),
    eyes: pick(own.eyes, from.eyes, 4),
    brows: pick(own.brows, from.brows, 5),
    beard: pick(own.beard, from.beard, 6),
    style: pick(own.style, from.style, 7),
  };
}

/** Headgear by kind and by the civ's age. */
export function hatFor(kind: number, civAge: number, age: number): Hat {
  if (age < 12) return "none";
  if (kind === 0) return "crown";
  if (civAge >= 7 && (kind === 6 || kind === 3)) return "space";
  if (kind === 1) return "helmet";
  if (kind === 2) return "hood";
  if (kind === 3) return civAge >= 6 ? "headset" : civAge >= 4 ? "tophat" : "cap";
  if (kind === 4) return "cap";
  if (kind === 5) return civAge >= 6 ? "headset" : civAge >= 3 ? "wig" : "hood";
  if (kind === 6) return civAge >= 4 ? "tophat" : "cap";
  return civAge >= 5 ? "cap" : "hood";
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const f = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${f(r1, r2)}${f(g1, g2)}${f(b1, b2)}`;
}

export function skinTone(index: number): string {
  const a = SKIN_BASE[index % 6]!;
  const b = SKIN_BASE[Math.floor(index / 6) % 6]!;
  // Never as dark as the backdrop: lift every tone a little toward Thatch.
  return mix(mix(a, b, 0.5), THATCH, 0.5);
}

export interface Look {
  id: number;
  parent: number;
  kind: number;
  age: number;
  civAge: number;
  folk: number;
  /** Civ colors: main and dark, as hex. */
  color: readonly [string, string];
}

class Canvas {
  readonly data = new Uint8ClampedArray(SIZE * SIZE * 4);
  put(x: number, y: number, hex: string): void {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    const [r, g, b] = rgb(hex);
    const i = (y * SIZE + x) * 4;
    this.data[i] = r;
    this.data[i + 1] = g;
    this.data[i + 2] = b;
    this.data[i + 3] = 255;
  }
  rect(x: number, y: number, w: number, h: number, hex: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, hex);
  }
}

/** The RGBA pixels of a portrait. */
export function renderFace(look: Look): Uint8ClampedArray {
  const f = faceOf(look.id, look.parent);
  const hat = hatFor(look.kind, look.civAge, look.age);
  const child = look.age < 14;
  const old = look.age >= 60;
  const c = new Canvas();
  const skin = skinTone(f.skin);
  const shade = mix(skin, DARK, 0.35);
  const lite = mix(skin, PAPER, 0.18);
  const hairColor = old ? mix(HAIR_TONES[f.hair]!, PAPER, 0.7) : HAIR_TONES[f.hair]!;
  const hairHi = mix(hairColor, PAPER, 0.25);
  const [main, dark] = look.color;

  // Backdrop: dark with a faint tint of the civ color.
  c.rect(0, 0, SIZE, SIZE, mix(BACK, main, 0.12));

  // Shoulders in the civ color, with a collar.
  const shoulderTop = 18;
  for (let y = shoulderTop; y < SIZE; y++) {
    const spread = 6 + (y - shoulderTop) * 2;
    for (let x = 12 - spread; x < 12 + spread; x++) c.put(x, y, (x + y + look.folk) % 7 === 0 && f.flavor > 1 ? dark : main);
  }
  c.rect(9, 18, 6, 1, dark);
  if (hat === "crown" || look.kind === 0) c.rect(11, 19, 2, 5, GOLD);
  else if (look.kind === 2) c.rect(11, 19, 2, 5, PAPER);
  else if (f.flavor === 0) c.rect(11, 19, 2, 5, dark);

  // Neck.
  c.rect(10, 16, 4, 3, shade);

  // Face by shape. Children are smaller and rounder.
  const cx = 12;
  const cy = child ? 12 : 11;
  const rx = child ? 5 : [5.8, 6.8, 5.2, 6.2][f.shape]!;
  const ry = child ? 5.4 : [7.0, 6.4, 7.6, 6.8][f.shape]!;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (x + 0.5 - cx - 0.5) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const d = f.shape === 3 ? Math.max(Math.abs(dx) * 0.95, Math.abs(dy) * 0.9) + 0.1 * (dx * dx + dy * dy) : Math.hypot(dx, dy);
      if (d <= 1) c.put(x, y, dx > 0.55 ? shade : dx < -0.6 || dy < -0.75 ? lite : skin);
    }
  }
  const top = Math.round(cy - ry);
  const bottom = Math.round(cy + ry);
  // Ears.
  const earY = cy + 1;
  c.put(Math.round(cx - rx) - 1, earY, shade);
  c.put(Math.round(cx + rx), earY, shade);

  // Hair behind the head for long styles.
  if (f.style === "long" && !child) {
    for (let y = top + 2; y < 20; y++) {
      c.put(Math.round(cx - rx) - 1, y, hairColor);
      c.put(Math.round(cx + rx), y, hairColor);
    }
  }
  if (f.style === "wild" && !child) {
    for (let y = top; y < cy + 3; y++) {
      c.put(Math.round(cx - rx) - 1, y, hairColor);
      c.put(Math.round(cx + rx), y, hairColor);
    }
  }

  // Hair on top.
  const bare = f.style === "bald" && !child;
  if (!bare) {
    const depth = f.style === "fringe" || child ? 3 : 2;
    for (let y = top - 1; y < top + depth; y++) {
      for (let x = 0; x < SIZE; x++) {
        const dx = (x - cx + 0.5) / (rx + 0.6);
        const dy = (y + 0.5 - cy) / (ry + 0.4);
        if (dx * dx + dy * dy <= 1.05 && (f.style !== "fringe" || y < top + 2 || x < cx - 1 || x > cx + 1)) c.put(x, y, (x + y) % 5 === 0 ? hairHi : hairColor);
      }
    }
    if (f.style === "bun" && !child) c.rect(11, top - 3, 3, 2, hairColor);
  } else {
    c.rect(11, top + 1, 2, 1, lite);
  }

  // Eyes, brows, nose, mouth.
  const eyeY = cy;
  const eyeGap = [3, 3, 4][f.eyes]!;
  const lx = cx - eyeGap;
  const rxp = cx + eyeGap - 1;
  c.put(lx, eyeY, INK);
  c.put(rxp, eyeY, INK);
  if (f.eyes === 1) {
    c.put(lx - 1, eyeY, shade);
    c.put(rxp + 1, eyeY, shade);
  }
  if (!child || f.brows === 0) {
    const browColor = bare || old ? mix(hairColor, shade, 0.4) : hairColor;
    const by = eyeY - 2 + (f.brows === 2 ? 1 : 0);
    c.put(lx, by, browColor);
    c.put(rxp, by, browColor);
    if (f.brows === 1) {
      c.put(lx - 1, by, browColor);
      c.put(rxp + 1, by, browColor);
    }
  }
  const noseY = eyeY + 2 + (f.nose === 2 ? 1 : 0);
  c.put(cx - 1, noseY, shade);
  if (f.nose >= 1) c.put(cx, noseY, shade);
  const mouthY = Math.min(bottom - 2, noseY + 2 + (f.mouth === 2 ? 1 : 0));
  c.put(cx - 1, mouthY, f.mouth === 1 ? RUST : BRICK);
  c.put(cx, mouthY, f.mouth === 1 ? RUST : BRICK);
  if (f.mouth === 0) {
    c.put(cx - 2, mouthY - 1, shade);
    c.put(cx + 1, mouthY - 1, shade);
  }

  // Beards.
  if (!child && look.age >= 16 && f.beard !== "none") {
    if (f.beard === "mustache" || f.beard === "short" || f.beard === "full") c.rect(cx - 2, mouthY - 1, 4, 1, hairColor);
    if (f.beard !== "mustache") {
      const rows = f.beard === "full" ? 4 : 2;
      for (let j = 0; j < rows; j++) {
        const y = mouthY + 1 + j;
        const inset = j >= 2 ? 1 : 0;
        for (let x = Math.round(cx - rx) + 1 + inset; x < Math.round(cx + rx) - inset; x++) if (y <= bottom + (f.beard === "full" ? 2 : 0)) c.put(x, y, j % 2 ? hairColor : hairHi);
      }
    }
  }

  // Wrinkles for the old.
  if (old) {
    c.put(lx - 1, eyeY + 1, shade);
    c.put(rxp + 1, eyeY + 1, shade);
  }

  headgear(c, hat, { cx, top, rx, cy }, main, dark, look.folk);
  return c.data;
}

function headgear(c: Canvas, hat: Hat, g: { cx: number; top: number; rx: number; cy: number }, main: string, dark: string, folk: number): void {
  const { cx, top, rx } = g;
  const left = Math.round(cx - rx) - 1;
  const width = Math.round(rx * 2) + 2;
  switch (hat) {
    case "crown":
      c.rect(left, top - 2, width, 5, INK);
      for (let i = 0; i < 4; i++) c.rect(left + 1 + Math.round((i * (width - 3)) / 3), top - 4, 1, 2, INK);
      c.rect(left + 1, top - 1, width - 2, 3, GOLD);
      c.rect(left + 1, top + 1, width - 2, 1, THATCH);
      for (let i = 0; i < 4; i++) c.rect(left + 1 + Math.round((i * (width - 3)) / 3), top - 3, 1, 2, GOLD);
      c.put(cx - 1, top, main);
      c.put(cx, top, main);
      break;
    case "helmet":
      c.rect(left, top - 2, width, 4, STEEL);
      c.rect(left + 1, top - 3, width - 2, 1, STEEL);
      c.rect(left + 2, top - 2, 2, 1, mix(STEEL, PAPER, 0.35));
      c.rect(cx - 1, top + 2, 2, 5, STEEL);
      c.rect(left, top + 2, 1, 4, DARK);
      c.rect(left + width - 1, top + 2, 1, 4, DARK);
      c.rect(cx - 1, top - 4, 2, 2, folk % 2 ? main : dark);
      break;
    case "hood":
      c.rect(left, top - 2, width, 4, dark);
      c.rect(left + 1, top - 3, width - 2, 1, dark);
      c.rect(left, top + 2, 2, 12, dark);
      c.rect(left + width - 2, top + 2, 2, 12, dark);
      c.rect(left + 2, top + 1, width - 4, 1, mix(dark, PAPER, 0.15));
      break;
    case "wig":
      c.rect(left - 1, top - 3, width + 2, 5, PAPER);
      c.rect(left - 1, top + 2, 3, 6, mix(PAPER, STONE, 0.3));
      c.rect(left + width - 2, top + 2, 3, 6, mix(PAPER, STONE, 0.3));
      c.rect(left + 3, top - 2, 3, 1, mix(PAPER, STONE, 0.3));
      break;
    case "tophat":
      c.rect(left - 1, top, width + 2, 1, INK);
      c.rect(left + 2, top - 6, width - 4, 6, INK);
      c.rect(left + 2, top - 2, width - 4, 1, main);
      break;
    case "cap":
      c.rect(left, top - 1, width, 3, main);
      c.rect(left + 1, top - 2, width - 2, 1, main);
      c.rect(left + 2, top + 2, width, 1, dark);
      break;
    case "headset":
      c.rect(left, top - 1, width, 1, STEEL);
      c.rect(left, top, 2, 4, INK);
      c.rect(left + width - 2, top, 2, 4, INK);
      c.rect(left + 1, top + 4, 4, 1, STEEL);
      c.put(left + 5, top + 5, INK);
      break;
    case "space":
      c.rect(left - 2, top - 4, width + 4, 2, PAPER);
      c.rect(left - 3, top - 2, 2, 17, PAPER);
      c.rect(left + width + 1, top - 2, 2, 17, PAPER);
      c.rect(left - 2, top - 2, width + 4, 1, mix(PAPER, STONE, 0.2));
      c.rect(left - 2, top + 13, width + 4, 1, STONE);
      c.put(left + 1, top, GLASS);
      c.put(left + 2, top - 1, GLASS);
      break;
    default:
      break;
  }
}

const cache = new Map<string, Uint8ClampedArray>();
export const CACHE_LIMIT = 300;

/** Portraits are cached, at most 300. */
export function portraitPixels(look: Look): Uint8ClampedArray {
  const key = `${look.id}|${look.parent}|${look.kind}|${[12, 14, 16, 60].filter((limit) => look.age >= limit).length}|${look.civAge}|${look.folk}|${look.color[0]}`;
  const found = cache.get(key);
  if (found) {
    cache.delete(key);
    cache.set(key, found);
    return found;
  }
  const made = renderFace(look);
  cache.set(key, made);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  return made;
}

export const cacheSize = (): number => cache.size;

export function portrait(look: Look, pixels = 48): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas.className = "portrait";
  canvas.style.width = canvas.style.height = `${pixels}px`;
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(portraitPixels(look)), SIZE, SIZE), 0, 0);
  return canvas;
}
