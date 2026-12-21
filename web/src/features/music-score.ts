// The composer: pure functions, no audio. The same age, mood, bar and seed always give the same notes.
// Variety comes from a hash of the bar number and the world's seed, never from Math.random.

export type Voice =
  | "frame" | "hand" | "rattle" | "brush" | "click" // drums and noise, no pitch
  | "flute" | "recorder" | "fiddle" | "concertina" | "lyre" | "lute" | "piano" | "keys" | "bell" | "arp" // melody
  | "drone" | "pad" | "chant" | "strings" // sustained, the only voices left while the sim is paused
  | "bass" | "sub";

/** One note of one bar. Times are seconds from the start of the bar. Drums have pitch 0. */
export interface Note {
  time: number;
  length: number;
  pitch: number;
  voice: Voice;
  loudness: number;
}

/** What goes on in the world. Dark and bright change the scale, the register and the busyness. */
export interface Mood {
  /** Share of realms at war, 0 to 1. */
  war: number;
  golden: boolean;
  disaster: boolean;
  /** 0439: the culture of the greatest realm, from TRADITIONS, which colors the scale of calm times. */
  culture?: number;
}

export const CALM: Mood = { war: 0, golden: false, disaster: false };
export const SECTION_BARS = 8;
export const LOWEST = 36;
export const HIGHEST = 96;
export const PERCUSSION: ReadonlySet<Voice> = new Set<Voice>(["frame", "hand", "rattle", "brush", "click"]);
/** What stays when the sim is paused. */
export const PADS: ReadonlySet<Voice> = new Set<Voice>(["drone", "pad", "chant", "strings"]);

export interface Scale {
  /** MIDI number of the tonic, 50 to 61. */
  tonic: number;
  /** Semitones above the tonic, ascending. */
  steps: readonly number[];
}

/** Hash of whole numbers to 32 bits. */
export function hash(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const part of parts) {
    h ^= Math.floor(part) | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** An item of a list that is known to be long enough. */
export function nth<T>(list: readonly T[], i: number): T {
  return list[i] as T;
}

/** A hash as a number from 0 up to 1. */
export function unit(h: number): number {
  return h / 4294967296;
}

type Modes = { base: number[]; dark: number[]; bright: number[] };
type Shape = "triad" | "open" | "sus2" | "seventh" | "none";

interface Spec {
  steps: number;
  step: number;
  modes: Modes;
  shape: Shape;
  lead: Voice;
  leadOct: number;
  leadGain: number;
  /** Chance that a two-bar phrase of the melody is left out. */
  rest: number;
  /** Longest melody note, in steps. */
  hold: number;
  /** Steps of a bar where a melody note may start. */
  slots: number[];
}

const PENTATONIC: Modes = { base: [0, 2, 5, 7, 9], dark: [0, 3, 5, 7, 10], bright: [0, 2, 4, 7, 9] };
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const AEOLIAN = [0, 2, 3, 5, 7, 8, 10];
const IONIAN = [0, 2, 4, 5, 7, 9, 11];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];

const SPECS: readonly Spec[] = [
  { steps: 8, step: 0.5, modes: PENTATONIC, shape: "none", lead: "flute", leadOct: 1, leadGain: 0.5, rest: 0.35, hold: 4, slots: [0, 2, 3, 4, 6] },
  { steps: 6, step: 0.65, modes: { base: AEOLIAN, dark: PHRYGIAN, bright: DORIAN }, shape: "triad", lead: "lyre", leadOct: 1, leadGain: 0.5, rest: 0.3, hold: 3, slots: [0, 2, 3, 4] },
  { steps: 8, step: 0.55, modes: { base: DORIAN, dark: AEOLIAN, bright: MIXOLYDIAN }, shape: "open", lead: "recorder", leadOct: 1, leadGain: 0.42, rest: 0.3, hold: 4, slots: [0, 2, 4, 6] },
  { steps: 6, step: 0.38, modes: { base: IONIAN, dark: DORIAN, bright: LYDIAN }, shape: "triad", lead: "fiddle", leadOct: 1, leadGain: 0.34, rest: 0.25, hold: 3, slots: [0, 1, 2, 3, 4, 5] },
  { steps: 8, step: 0.5, modes: { base: IONIAN, dark: AEOLIAN, bright: LYDIAN }, shape: "triad", lead: "piano", leadOct: 1, leadGain: 0.42, rest: 0.35, hold: 4, slots: [0, 2, 4, 6] },
  { steps: 8, step: 0.55, modes: { base: DORIAN, dark: AEOLIAN, bright: MIXOLYDIAN }, shape: "seventh", lead: "keys", leadOct: 1, leadGain: 0.34, rest: 0.4, hold: 4, slots: [0, 2, 3, 5, 6] },
  { steps: 16, step: 0.25, modes: { base: DORIAN, dark: AEOLIAN, bright: LYDIAN }, shape: "triad", lead: "arp", leadOct: 2, leadGain: 0.26, rest: 0.55, hold: 4, slots: [0, 4, 6, 8, 12] },
  { steps: 8, step: 1, modes: { base: LYDIAN, dark: AEOLIAN, bright: IONIAN }, shape: "sus2", lead: "bell", leadOct: 2, leadGain: 0.3, rest: 0.7, hold: 8, slots: [0, 3, 5] },
];

/** Seconds in one bar of an age. */
export function barSeconds(age: number): number {
  const spec = nth(SPECS, clampAge(age));
  return spec.steps * spec.step;
}

function clampAge(age: number): number {
  return Math.max(0, Math.min(SPECS.length - 1, Math.floor(age)));
}

function darkOf(mood: Mood): boolean {
  return mood.war >= 0.35 || mood.disaster;
}

function brightOf(mood: Mood): boolean {
  return mood.golden && !darkOf(mood);
}

const MAJOR_PENTA = [0, 2, 4, 7, 9];
const MINOR_PENTA = [0, 3, 5, 7, 10];
const HIJAZ = [0, 1, 4, 5, 7, 8, 10];
/**
 * 0439: the scale each culture plays in calm times, in TRADITIONS order (map/deep/traditions.ts). Wars,
 * disasters and golden ages still bring the age's own dark and bright scales. Made up for color.
 */
export const CULTURE_SCALES: readonly (readonly number[])[] = [
  [0, 2, 3, 5, 7, 8, 11], // birch and onion domes: harmonic minor
  DORIAN, // columns and red tiles
  HIJAZ, // blue domes and wind towers
  AEOLIAN, // long halls and dragon gables
  [0, 2, 4, 5, 7, 9, 10], // round houses and standing stones: mixolydian
  MAJOR_PENTA, // sweeping roofs on posts
  MAJOR_PENTA, // upturned eaves and red columns
  [0, 1, 5, 7, 8], // dark tiles and white paper: in scale
  [0, 1, 4, 5, 7, 8, 11], // carved stone and roof pavilions: double harmonic
  HIJAZ, // arches around shady courts
  MINOR_PENTA, // mud towers and toron beams
  MAJOR_PENTA, // round walls and painted bands
  MINOR_PENTA, // steps and stone crests
  MINOR_PENTA, // fitted stone on terraces
  MAJOR_PENTA, // stacked gables on stilts
  MINOR_PENTA, // white felt and wide skies
  HIJAZ, // pylons and painted columns
  MINOR_PENTA, // pueblos, lodges and mounds
];

/** The tonic is chosen once per world and age, so a change of mood keeps the key. */
export function scaleOf(age: number, mood: Mood, seed: number): Scale {
  const a = clampAge(age);
  const modes = nth(SPECS, a).modes;
  const calm = !darkOf(mood) && !brightOf(mood);
  // Tribal music and the later ages keep their own sound; the culture shows from the first cities to the age of sail.
  const own = calm && a >= 1 && a <= 3 && mood.culture !== undefined ? CULTURE_SCALES[mood.culture] : undefined;
  const steps = own ? [...own] : darkOf(mood) ? modes.dark : brightOf(mood) ? modes.bright : modes.base;
  return { tonic: 50 + (hash(seed, a, 1) % 12), steps };
}

/** Scale degree `d` (any integer, 0 is the tonic) to a MIDI number, `octave` octaves up. */
export function degreeToPitch(scale: Scale, d: number, octave = 0): number {
  const n = scale.steps.length;
  const whole = Math.floor(d / n);
  return scale.tonic + 12 * (whole + octave) + nth(scale.steps, d - whole * n);
}

/** Moves a pitch by octaves into the playable range. The pitch class stays. */
export function fit(pitch: number): number {
  let p = pitch;
  while (p < LOWEST) p += 12;
  while (p > HIGHEST) p -= 12;
  return p;
}

const SHAPES: Record<Shape, number[]> = {
  triad: [0, 2, 4],
  open: [0, 4, 7],
  sus2: [0, 4, 8, 1],
  seventh: [0, 2, 4, 6],
  none: [0],
};

/** True when the chord on this degree has a true fifth and, for triads and sevenths, a third that is not odd. */
function sounds(scale: Scale, root: number, shape: Shape): boolean {
  const interval = (a: number, b: number): number => (((degreeToPitch(scale, b) - degreeToPitch(scale, a)) % 12) + 12) % 12;
  if (shape === "none") return true;
  if (interval(root, root + 4) !== 7) return false;
  return shape === "sus2" || shape === "open" || [3, 4].includes(interval(root, root + 2));
}

const PROGRESSIONS = [[0, 3, 4], [0, 2, 3], [0, 4, 3], [0, 3, 2], [0, 2, 4]];

interface Context {
  age: number;
  spec: Spec;
  scale: Scale;
  seed: number;
  bar: number;
  sec: number;
  pos: number;
  dark: boolean;
  bright: boolean;
  /** Chord root as a scale degree. */
  root: number;
  /** Chord offsets as scale degrees. */
  shape: number[];
  out: Note[];
  length: number;
}

function chordRoot(scale: Scale, spec: Spec, age: number, seed: number, sec: number, pos: number): number {
  const prog = nth(PROGRESSIONS, (hash(seed, age, 2) + nth([0, 1, 0, 2], sec % 4)) % PROGRESSIONS.length);
  const chord = pos >> 1;
  const root = chord < 3 ? nth(prog, chord) : sec % 2 === 1 ? 4 : 0;
  return sounds(scale, root, spec.shape) ? root : 0;
}

/** Puts a note on a step of the bar, clipped so it ends inside the bar. */
function put(c: Context, voice: Voice, step: number, steps: number, pitch: number, loudness: number): void {
  const time = step * c.spec.step;
  const length = Math.min(steps * c.spec.step, c.length - time);
  if (length <= 0.01) return;
  c.out.push({ time, length, pitch: PERCUSSION.has(voice) ? 0 : fit(pitch), voice, loudness: Math.min(1, loudness) });
}

/** A note on a scale degree. */
function degree(c: Context, voice: Voice, step: number, steps: number, d: number, octave: number, loudness: number): void {
  put(c, voice, step, steps, degreeToPitch(c.scale, d, octave + (c.dark ? -1 : 0)), loudness * (c.dark ? 0.9 : 1));
}

function drum(c: Context, voice: Voice, step: number, loudness: number): void {
  put(c, voice, step, 1, 0, loudness);
}

interface Pitched {
  at: number;
  dur: number;
  d: number;
}

/** A motif of three to five notes over two bars, taken from a small bank so that it comes back. */
function motif(c: Context): Pitched[] {
  const bank = nth([0, 1, 0, 2], c.sec % 4);
  const ms = hash(c.seed, c.age, bank, 77);
  const slots: number[] = [];
  for (let bar = 0; bar < 2; bar++) for (const s of c.spec.slots) slots.push(bar * c.spec.steps + s);
  const density = c.age === 7 ? 0.5 : 0.55 + (c.bright ? 0.15 : 0);
  const at = slots.filter((slot, i) => i === 0 || unit(hash(ms, slot, 1)) < density).slice(0, 5);
  if (at.length < 3) at.push(...slots.filter((s) => !at.includes(s)).slice(0, 3 - at.length));
  at.sort((a, b) => a - b);
  let d = nth([0, 2, 4, 1], ms % 4);
  return at.map((slot, i) => {
    if (i > 0) d = Math.max(-2, Math.min(6, d + nth([-2, -1, -1, 1, 1, 2], hash(ms, i, 3) % 6)));
    const next = i + 1 < at.length ? nth(at, i + 1) : slot + c.spec.hold;
    return { at: slot, dur: Math.min(next - slot, c.spec.hold), d };
  });
}

/** The motif for one two-bar group of a section: statement, answer, statement, close. */
function phrase(c: Context, group: number): Pitched[] {
  const base = motif(c);
  const h = hash(c.seed, c.age, c.sec, 71);
  if (group === 1) {
    const variant = h % 3;
    if (variant === 0) return base.map((n) => ({ ...n, d: n.d + 1 }));
    if (variant === 1) return base.map((n) => ({ ...n, d: 2 * nth(base, 0).d - n.d }));
    return base.slice(0, -1).map((n, i, all) => (i === all.length - 1 ? { ...n, dur: c.spec.hold } : n));
  }
  if (group === 2) return base.map((n) => ({ ...n, d: n.d + nth([0, 0, 2, -1], (h >>> 4) % 4) }));
  if (group === 3) {
    const kept = base.slice(0, 3).map((n) => ({ ...n }));
    kept[kept.length - 1] = { ...nth(kept, kept.length - 1), d: c.root, dur: c.spec.hold };
    return kept;
  }
  return base;
}

/** True for the chord tones, as degrees away from the chord root. */
function snap(d: number, root: number, n: number): number {
  const tone = (x: number): boolean => [0, 2, 4].includes((((x - root) % n) + n) % n);
  for (const off of [0, -1, 1, -2, 2]) if (tone(d + off)) return d + off;
  return d;
}

function lead(c: Context): void {
  const group = c.pos >> 1;
  if (c.pos === 7) return;
  if (group > 0 && unit(hash(c.seed, c.age, c.sec, group, 9)) < c.spec.rest) return;
  const half = c.pos & 1;
  const n = c.scale.steps.length;
  const octave = c.spec.leadOct + (c.bright ? 1 : 0);
  for (const note of phrase(c, group)) {
    const step = note.at - half * c.spec.steps;
    if (step < 0 || step >= c.spec.steps) continue;
    const strong = step % (c.spec.steps / 2) === 0;
    const d = strong ? snap(note.d, c.root, n) : note.d;
    const loud = c.spec.leadGain * (0.8 + 0.2 * unit(hash(c.seed, c.bar, note.at, 5)));
    degree(c, c.spec.lead, step, strong ? note.dur : Math.min(note.dur, 2), d, octave, loud);
  }
}

/** Chord tones as degrees, in the chord's order. */
function chord(c: Context): number[] {
  return c.shape.map((off) => c.root + off);
}

function drone(c: Context, voice: Voice, loudness: number): void {
  // The drone stays on the tonic and its fifth, which every scale of the early ages has.
  const fifth = c.scale.steps.indexOf(7);
  put(c, voice, 0, c.spec.steps, degreeToPitch(c.scale, 0, -1), loudness);
  if (fifth > 0) put(c, voice, 0, c.spec.steps, degreeToPitch(c.scale, fifth, -1), loudness * 0.7);
}

function sustained(c: Context, voice: Voice, octave: number, loudness: number): void {
  for (const d of chord(c)) degree(c, voice, 0, c.spec.steps, d, octave, loudness);
}

function pick<T>(c: Context, k: number, list: readonly T[]): T {
  return nth(list, hash(c.seed, c.age, c.sec, k) % list.length);
}

const ACCOMPANIMENT: ((c: Context) => void)[] = [
  // Tribal: frame drums, rattles, a drone under the flute.
  (c) => {
    for (const s of pick(c, 3, [[0, 5], [0, 3, 5], [0, 6]])) drum(c, "frame", s, s === 0 ? 0.7 : 0.4);
    if (c.pos === 7) for (const s of [6, 7]) drum(c, "frame", s, 0.25);
    if (c.sec % 2 === 1) for (const s of [1, 3, 5, 7]) drum(c, "rattle", s, 0.2);
    drone(c, "drone", 0.3);
  },
  // Ancient: a lyre strummed under the lead, a low drone and a hand drum.
  (c) => {
    drone(c, "drone", 0.3);
    chord(c).forEach((d, i) => degree(c, "lyre", i * 0.12, 3, d, 0, 0.34));
    if (c.pos % 2 === 0) drum(c, "hand", 0, 0.4);
    if (c.pos % 4 === 2) drum(c, "hand", 3, 0.24);
  },
  // Medieval: a lute with open fifths, a slow chant-like pad.
  (c) => {
    const tones = chord(c);
    for (let s = 0; s < 8; s += 2) degree(c, "lute", s, 2, nth(tones, (s >> 1) % 3), -1, 0.3);
    sustained(c, "chant", -1, 0.3);
  },
  // Sail: oom-pah concertina chords in 6/8, a soft pad.
  (c) => {
    const tones = chord(c);
    degree(c, "concertina", 0, 2, nth(tones, 0), -1, 0.3);
    tones.forEach((d) => degree(c, "concertina", 3, 2, d, 0, 0.22));
    sustained(c, "pad", -1, 0.12);
  },
  // Industrial: a steady piano figure like a machine, strings underneath.
  (c) => {
    const tones = chord(c);
    for (let s = 0; s < 8; s++) degree(c, "piano", s, 1, nth(tones, nth([0, 2, 1, 2], s % 4)), -1, s % 4 === 0 ? 0.24 : 0.16);
    for (let s = 0; s < 8; s += 2) drum(c, "click", s, 0.12);
    sustained(c, "strings", -1, 0.2);
  },
  // Modern: warm seventh chords, a walking upright bass, brushes.
  (c) => {
    const tones = chord(c);
    const stab = pick(c, 6, [[0, 5], [0, 3], [1, 5]]);
    for (const s of stab) tones.forEach((d) => degree(c, "keys", s, 3, d, 0, 0.2));
    [0, 2, 4, 6].forEach((s, i) => degree(c, "bass", s, 2, nth(tones, nth([0, 1, 2, 1], i)), -1, 0.38));
    for (const s of [2, 6]) drum(c, "brush", s, 0.2);
    drum(c, "brush", 0, 0.1);
    sustained(c, "pad", -1, 0.07);
  },
  // Information: a soft arpeggio, a sub bass, a few clicks.
  (c) => {
    const tones = chord(c);
    for (let s = 0; s < 16; s++) {
      if (unit(hash(c.seed, c.bar, s, 8)) < 0.25) continue;
      degree(c, "arp", s, 1, nth(tones, nth([0, 1, 2, 1], s % 4)), 0, s % 4 === 0 ? 0.2 : 0.13);
    }
    degree(c, "sub", 0, 12, c.root, -2, 0.45);
    for (let k = 0; k < 2; k++) drum(c, "click", hash(c.seed, c.bar, k, 4) % 16, 0.12);
    sustained(c, "pad", -1, 0.12);
  },
  // Space: wide slow pads and a few bells.
  (c) => {
    for (const [i, d] of chord(c).entries()) degree(c, "pad", 0, 8, d, i < 2 ? -1 : 0, 0.2);
  },
];

/** The notes of one bar, in time order. */
export function composeBar(age: number, mood: Mood, bar: number, seed: number): Note[] {
  const a = clampAge(age);
  const spec = nth(SPECS, a);
  const scale = scaleOf(a, mood, seed);
  const sec = Math.floor(bar / SECTION_BARS);
  const pos = bar - sec * SECTION_BARS;
  const root = chordRoot(scale, spec, a, seed, sec, pos);
  const c: Context = {
    age: a, spec, scale, seed, bar, sec, pos, root,
    dark: darkOf(mood), bright: brightOf(mood),
    shape: SHAPES[spec.shape], out: [], length: spec.steps * spec.step,
  };
  nth(ACCOMPANIMENT, a)(c);
  lead(c);
  return c.out.sort((x, y) => x.time - y.time || x.pitch - y.pitch);
}
