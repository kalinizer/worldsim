// Plays the score: one lane per age, a shared echo and reverb, a limiter at the end.
// Notes are scheduled just ahead of the audio clock, so the timer can wobble without drift.

import { barSeconds, CALM, composeBar, degreeToPitch, hash, type Mood, nth, PADS, SECTION_BARS, scaleOf, unit, type Note } from "./music-score";
import { type Bus, impulse, playNote, tailOf } from "./music-voices";

export const MAX_VOICES = 24;
/** Overall level before the user's volume: about -20 dB. */
export const LEVEL = 0.25;
const LOOK_AHEAD = 0.3;
const COMPOSE_AHEAD = 2;

type Context = BaseAudioContext;

/** How much echo and reverb each age gets, and a trim so the ages sound equally loud. */
const AGE_FX = [
  { echo: 0.1, verb: 0.3, trim: 1 },
  { echo: 0.2, verb: 0.35, trim: 1 },
  { echo: 0.15, verb: 0.5, trim: 1 },
  { echo: 0.1, verb: 0.25, trim: 1 },
  { echo: 0.1, verb: 0.3, trim: 1 },
  { echo: 0.15, verb: 0.3, trim: 1 },
  { echo: 0.45, verb: 0.4, trim: 1 },
  { echo: 0.7, verb: 0.8, trim: 1 },
];

/** The end of the chain: limiter, then level. Feeds a destination. */
export interface Master {
  input: GainNode;
  echo: GainNode;
  verb: GainNode;
  level: GainNode;
}

export function buildMaster(ctx: Context, destination: AudioNode, volume: number): Master {
  const input = ctx.createGain();
  const level = ctx.createGain();
  level.gain.value = volume * LEVEL;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.knee.value = 8;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.3;
  input.connect(limiter).connect(level).connect(destination);

  const echo = ctx.createGain();
  const delay = ctx.createDelay(2);
  delay.delayTime.value = 0.62;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.42;
  const soften = ctx.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 2400;
  echo.connect(delay);
  delay.connect(soften).connect(feedback).connect(delay);
  soften.connect(input);

  const verb = ctx.createGain();
  const room = ctx.createConvolver();
  room.buffer = impulse(ctx);
  const wash = ctx.createGain();
  wash.gain.value = 0.7;
  verb.connect(room).connect(wash).connect(input);
  return { input, echo, verb, level };
}

interface Queued {
  at: number;
  note: Note;
  bar: number;
}

/** One age playing: composes bar after bar, and fades in or out as a whole. */
class Lane {
  readonly bus: Bus;
  readonly fades: GainNode[];
  readonly queue: Queued[] = [];
  mood: Mood;
  bar: number;
  next: number;
  /** No bars start after this time. */
  until = Infinity;

  constructor(
    readonly ctx: Context,
    master: Master,
    readonly age: number,
    mood: Mood,
    bar: number,
    start: number,
    fadeIn: number,
    first: boolean,
  ) {
    this.mood = mood;
    this.bar = bar;
    this.next = start;
    const fx = nth(AGE_FX, age);
    const dry = ctx.createGain();
    dry.gain.value = fx.trim;
    const wet = ctx.createGain();
    wet.gain.value = fx.trim;
    const fadeDry = ctx.createGain();
    const fadeWet = ctx.createGain();
    this.fades = [fadeDry, fadeWet];
    dry.connect(fadeDry).connect(master.input);
    wet.connect(fadeWet);
    const toEcho = ctx.createGain();
    toEcho.gain.value = fx.echo;
    const toVerb = ctx.createGain();
    toVerb.gain.value = fx.verb;
    fadeWet.connect(toEcho).connect(master.echo);
    fadeWet.connect(toVerb).connect(master.verb);
    this.bus = { dry, wet };
    for (const fade of this.fades) {
      fade.gain.value = 0;
      ramp(fade.gain, start, first ? 1.5 : fadeIn, true);
    }
  }

  fadeOut(start: number, seconds: number): void {
    for (const fade of this.fades) {
      ramp(fade.gain, start, seconds, false);
    }
    this.until = start + seconds;
  }

  dispose(): void {
    this.bus.dry.disconnect();
    this.bus.wet.disconnect();
    for (const fade of this.fades) fade.disconnect();
  }
}

/** An equal-power fade as short straight steps. Curves of the Web Audio API are not used: some browsers drop them. */
function ramp(param: AudioParam, start: number, seconds: number, up: boolean): void {
  const steps = 16;
  param.setValueAtTime(up ? 0 : 1, start);
  for (let i = 1; i <= steps; i++) {
    const x = i / steps;
    param.linearRampToValueAtTime(Math.sin((up ? x : 1 - x) * Math.PI * 0.5), start + seconds * x);
  }
}

/** What the mixer is asked to play. */
export interface Wanted {
  age: number;
  mood: Mood;
}

/** Plays lanes into a master. Call `step` with the current audio time every 100 ms or so. */
export class Mixer {
  thin = false;
  wanted: Wanted = { age: 0, mood: CALM };
  readonly ending: Lane[] = [];
  /** Ends of the notes that are still sounding. */
  #busy: number[] = [];
  #current: Lane | null = null;
  #lastBell = -100;

  constructor(
    readonly ctx: Context,
    readonly master: Master,
    readonly seed: number,
    /** The bar to start from. A multiple of the section length unless a test wants a nearby crossfade. */
    readonly startBar = 0,
  ) {}

  get age(): number | null {
    return this.#current ? this.#current.age : null;
  }

  get voices(): number {
    return this.#busy.length;
  }

  step(now: number, ahead = LOOK_AHEAD): void {
    this.#busy = this.#busy.filter((end) => end > now);
    if (!this.#current) this.#current = new Lane(this.ctx, this.master, this.wanted.age, this.wanted.mood, this.startBar, now + 0.15, 1.5, true);
    this.#compose(now, ahead);
    for (const lane of [this.#current, ...this.ending]) this.#play(lane, now, ahead);
    // An offline render plays later than it is built, so nothing may be cut loose in it.
    const gone = this.ctx instanceof OfflineAudioContext ? [] : this.ending.filter((l) => l.until + 6 < now);
    for (const lane of gone) {
      lane.dispose();
      this.ending.splice(this.ending.indexOf(lane), 1);
    }
  }

  /** Composes bars ahead of time, and switches age at a section boundary. */
  #compose(now: number, ahead: number): void {
    let lane = this.#current as Lane;
    for (const old of this.ending) this.#fill(old, now + ahead);
    while (lane.next < now + COMPOSE_AHEAD + ahead) {
      if (lane.bar % SECTION_BARS === 0) {
        lane.mood = this.wanted.mood;
        if (lane.age !== this.wanted.age && lane.next >= now - 1) {
          const seconds = 4 + (hash(this.seed, lane.bar) % 5);
          const next = new Lane(this.ctx, this.master, this.wanted.age, this.wanted.mood, lane.bar, lane.next, seconds, false);
          lane.fadeOut(lane.next, seconds);
          this.ending.push(lane);
          this.#current = lane = next;
          continue;
        }
      }
      this.#bar(lane);
    }
  }

  #fill(lane: Lane, now: number): void {
    while (lane.next < Math.min(now + COMPOSE_AHEAD, lane.until)) this.#bar(lane);
  }

  #bar(lane: Lane): void {
    for (const note of composeBar(lane.age, lane.mood, lane.bar, this.seed)) lane.queue.push({ at: lane.next + note.time, note, bar: lane.bar });
    lane.next += barSeconds(lane.age);
    lane.bar++;
  }

  #play(lane: Lane, now: number, ahead: number): void {
    while (lane.queue.length > 0 && nth(lane.queue, 0).at < now + ahead) {
      const { at, note, bar } = lane.queue.shift() as Queued;
      if (at >= lane.until || at < now - 0.5 - ahead) continue;
      if (this.thin && !PADS.has(note.voice)) continue;
      if (this.#busy.length >= MAX_VOICES && !PADS.has(note.voice)) continue;
      const start = Math.max(at, now + 0.01);
      playNote(this.ctx, lane.bus, note, start, bar);
      this.#busy.push(start + tailOf(note));
    }
  }

  /** One soft bell for a turning point of the world. Not more than one every 20 seconds. */
  bell(now: number): void {
    const lane = this.#current;
    if (!lane || now - this.#lastBell < 20) return;
    this.#lastBell = now;
    const scale = scaleOf(lane.age, lane.mood, this.seed);
    const pitch = degreeToPitch(scale, nth([0, 2, 4], Math.floor(unit(hash(this.seed, Math.floor(now))) * 3)), 2);
    const note: Note = { time: 0, length: 3, pitch: pitch > 90 ? pitch - 12 : pitch, voice: "bell", loudness: 0.45 };
    playNote(this.ctx, lane.bus, note, now + 0.03, 0);
    this.#busy.push(now + 3.5);
  }
}

/** The ages to play in an offline render: from `at` seconds on, play `age`. */
export interface Plan {
  at: number;
  age: number;
  mood?: Mood;
}

/** Renders the mixer into an offline context. For the tests and for nothing else. */
export async function renderOffline(plan: Plan[], seed: number, seconds: number, startBar = 0): Promise<Float32Array[]> {
  const rate = 44100;
  const ctx = new OfflineAudioContext(2, Math.floor(rate * seconds), rate);
  const master = buildMaster(ctx, ctx.destination, 1);
  const mixer = new Mixer(ctx, master, seed, startBar);
  for (let t = 0; t < seconds; t += 0.1) {
    const now = [...plan].reverse().find((p) => p.at <= t) ?? nth(plan, 0);
    mixer.wanted = { age: now.age, mood: now.mood ?? CALM };
    mixer.step(t);
  }
  const buffer = await ctx.startRendering();
  return [buffer.getChannelData(0), buffer.getChannelData(1)];
}
