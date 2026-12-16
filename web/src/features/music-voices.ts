// The instruments. Everything is synthesized: oscillators with envelopes, filtered noise,
// Karplus-Strong plucks rendered into buffers, FM bells. No sound files.

import { hash, type Note, type Voice } from "./music-score";

/** Where a note goes: straight to the mix, and a send to the shared echo and reverb. */
export interface Bus {
  dry: AudioNode;
  wet: AudioNode;
}

type Context = BaseAudioContext;

/** How long a note rings after it was struck, in seconds. */
const TAILS: Record<Voice, number> = {
  frame: 0.5, hand: 0.4, rattle: 0.25, brush: 0.4, click: 0.1,
  flute: 0.3, recorder: 0.3, fiddle: 0.3, concertina: 0.2, lyre: 2.4, lute: 1.8, piano: 1.8, keys: 1.4, bell: 3.5, arp: 0.5,
  drone: 2, pad: 2, chant: 2, strings: 2, bass: 0.5, sub: 0.4,
};

/** How much of each voice goes to echo and reverb, 0 to 1. */
const WET: Partial<Record<Voice, number>> = {
  flute: 0.5, recorder: 0.4, fiddle: 0.25, lyre: 0.35, lute: 0.2, keys: 0.3, bell: 0.9, arp: 0.5, pad: 0.4, chant: 0.4, strings: 0.2, piano: 0.2, click: 0.4, drone: 0.2,
};

/** Level of each voice against the others. */
const GAIN: Record<Voice, number> = {
  frame: 1, hand: 0.9, rattle: 0.7, brush: 0.7, click: 0.6,
  flute: 0.9, recorder: 0.8, fiddle: 0.7, concertina: 0.6, lyre: 1.1, lute: 1.1, piano: 0.9, keys: 0.8, bell: 0.8, arp: 0.8,
  drone: 0.8, pad: 0.7, chant: 0.8, strings: 0.7, bass: 1, sub: 0.9,
};

/** Seconds a note keeps its voice busy, for the voice count. */
export function tailOf(note: Note): number {
  return note.length + TAILS[note.voice];
}

export function frequency(pitch: number): number {
  return 440 * 2 ** ((pitch - 69) / 12);
}

const noises = new WeakMap<Context, AudioBuffer>();
const plucks = new WeakMap<Context, Map<string, AudioBuffer>>();

/** Two seconds of white noise from our own hash, the same on every run. */
function noise(ctx: Context): AudioBuffer {
  let buffer = noises.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (hash(i, 99) / 2147483648) - 1;
    noises.set(ctx, buffer);
  }
  return buffer;
}

/** An impulse response for the reverb: decaying noise that gets darker as it fades. */
export function impulse(ctx: Context, seconds = 3): AudioBuffer {
  const buffer = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      const x = i / data.length;
      const white = hash(i, channel, 31) / 2147483648 - 1;
      low += (white - low) * (0.6 - 0.5 * x);
      data[i] = low * (1 - x) ** 2.5 * Math.min(1, i / 400);
    }
  }
  return buffer;
}

/** A Karplus-Strong string, with a tuning allpass so high notes are not out of tune. */
function pluckBuffer(ctx: Context, pitch: number, seconds: number, decay: number, bright: number): AudioBuffer {
  const key = `${pitch}:${seconds}:${decay}:${bright}`;
  let cache = plucks.get(ctx);
  if (!cache) plucks.set(ctx, (cache = new Map()));
  const cached = cache.get(key);
  if (cached) return cached;
  const rate = ctx.sampleRate;
  const total = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(1, total, rate);
  const out = buffer.getChannelData(0);
  const delay = rate / frequency(pitch) - 0.5;
  const n = Math.max(2, Math.floor(delay));
  const frac = delay - n;
  const coefficient = (1 - frac) / (1 + frac);
  const ring = new Float32Array(n);
  let smooth = 0;
  for (let i = 0; i < n; i++) {
    smooth += (hash(i, pitch, 7) / 2147483648 - 1 - smooth) * (1 - bright);
    ring[i] = smooth;
  }
  let last = 0;
  let apIn = 0;
  let apOut = 0;
  let peak = 1e-6;
  for (let i = 0; i < total; i++) {
    const k = i % n;
    const x = ring[k] ?? 0;
    const low = (x + last) * 0.5 * decay;
    last = x;
    const y = coefficient * low + apIn - coefficient * apOut;
    apIn = low;
    apOut = y;
    ring[k] = y;
    out[i] = y;
    if (i < n * 4) peak = Math.max(peak, Math.abs(y));
  }
  const fade = Math.floor(rate * 0.05);
  for (let i = 0; i < total; i++) out[i] = ((out[i] ?? 0) / peak) * (i > total - fade ? (total - i) / fade : 1);
  if (cache.size > 80) cache.delete(cache.keys().next().value as string);
  cache.set(key, buffer);
  return buffer;
}

function gainNode(ctx: Context, value = 0): GainNode {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}

function filter(ctx: Context, type: BiquadFilterType, frequencyHz: number, q = 0.7): BiquadFilterNode {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = Math.min(frequencyHz, ctx.sampleRate / 2 - 100);
  node.Q.value = q;
  return node;
}

function oscillator(ctx: Context, type: OscillatorType, hz: number, start: number, stop: number, detune = 0): OscillatorNode {
  const node = ctx.createOscillator();
  node.type = type;
  node.frequency.value = hz;
  node.detune.value = detune;
  node.start(start);
  node.stop(stop);
  return node;
}

function noiseSource(ctx: Context, start: number, stop: number, offset: number): AudioBufferSourceNode {
  const node = ctx.createBufferSource();
  node.buffer = noise(ctx);
  node.loop = true;
  node.start(start, offset % 1.5);
  node.stop(stop);
  return node;
}

/** Rises from silence, holds and falls back to silence. Never a click. */
function swell(param: AudioParam, start: number, attack: number, peak: number, end: number, release: number): void {
  param.setValueAtTime(0, start);
  param.linearRampToValueAtTime(peak, start + attack);
  param.setValueAtTime(peak, Math.max(start + attack, end));
  param.linearRampToValueAtTime(0, end + release);
}

/** A quick strike that dies away. */
function strike(param: AudioParam, start: number, peak: number, tau: number, end: number): void {
  param.setValueAtTime(0, start);
  param.linearRampToValueAtTime(peak, start + 0.004);
  param.setTargetAtTime(0, start + 0.004, tau);
  param.setValueAtTime(0, end);
}

type Maker = (ctx: Context, out: AudioNode, t: number, note: Note, hz: number, vel: number, h: number) => void;

function chain(out: AudioNode, ...nodes: AudioNode[]): AudioNode {
  let last: AudioNode = out;
  for (const node of nodes.reverse()) {
    node.connect(last);
    last = node;
  }
  return last;
}

/** A sustained tone from several detuned oscillators through a low-pass, with a slow swell. */
function sustainedTone(type: OscillatorType, detunes: number[], cutoffRatio: number, maxCutoff: number, attack: number, release: number): Maker {
  return (ctx, out, t, note, hz, vel) => {
    const end = t + note.length;
    const a = Math.min(attack, note.length * 0.4);
    const env = gainNode(ctx);
    swell(env.gain, t, a, vel, end, Math.min(release, a * 1.5 + 0.2));
    const low = filter(ctx, "lowpass", Math.min(hz * cutoffRatio, maxCutoff), 0.5);
    chain(out, env, low);
    detunes.forEach((cents, i) => {
      const pan = ctx.createStereoPanner();
      pan.pan.value = detunes.length > 1 ? (i / (detunes.length - 1) - 0.5) * 1.2 : 0;
      pan.connect(low);
      const osc = oscillator(ctx, type, hz, t, end + release + 0.05, cents);
      const level = gainNode(ctx, 1 / detunes.length);
      osc.connect(level).connect(pan);
    });
  };
}

function plucked(seconds: number, decay: number, bright: number, level: number): Maker {
  return (ctx, out, t, note, _hz, vel) => {
    const source = ctx.createBufferSource();
    source.buffer = pluckBuffer(ctx, note.pitch, seconds, decay, bright);
    const env = gainNode(ctx, vel * level);
    chain(out, env);
    source.connect(env);
    source.start(t);
  };
}

/** Frequency modulation: a carrier and a modulator whose strength falls away. */
function fm(ratio: number, index: number, ring: number, level: number): Maker {
  return (ctx, out, t, _note, hz, vel) => {
    const end = t + ring;
    const env = gainNode(ctx);
    strike(env.gain, t, vel * level, ring / 6.5, end);
    env.connect(out);
    const carrier = oscillator(ctx, "sine", hz, t, end);
    const modulator = oscillator(ctx, "sine", hz * ratio, t, end);
    const depth = gainNode(ctx);
    depth.gain.setValueAtTime(hz * index, t);
    depth.gain.setTargetAtTime(hz * index * 0.1, t, ring / 5);
    modulator.connect(depth).connect(carrier.frequency);
    carrier.connect(env);
  };
}

/** Breathy wind tone: sine and a little noise around the pitch, with vibrato. */
function wind(harmonic: number, breath: number, vibrato: number, attack: number): Maker {
  return (ctx, out, t, note, hz, vel, h) => {
    const end = t + note.length;
    const env = gainNode(ctx);
    swell(env.gain, t, attack, vel, end, 0.15);
    env.connect(out);
    const stop = end + 0.2;
    const tone = oscillator(ctx, "sine", hz, t, stop);
    const upper = oscillator(ctx, "triangle", hz * 2, t, stop);
    const upperGain = gainNode(ctx, harmonic);
    tone.connect(env);
    upper.connect(upperGain).connect(env);
    if (vibrato > 0) {
      const lfo = oscillator(ctx, "sine", 5 + (h % 10) / 10, t, stop);
      const depth = gainNode(ctx, hz * vibrato);
      lfo.connect(depth);
      depth.connect(tone.frequency);
      depth.connect(upper.frequency);
    }
    const air = noiseSource(ctx, t, stop, h);
    const band = filter(ctx, "bandpass", hz * 2, 3);
    const airGain = gainNode(ctx, breath);
    air.connect(band).connect(airGain).connect(env);
  };
}

/** A bowed or reed tone: sawtooth through a low-pass. */
function reed(detunes: number[], cutoffRatio: number, vibrato: number, attack: number, level: number): Maker {
  return (ctx, out, t, note, hz, vel, h) => {
    const end = t + note.length;
    const env = gainNode(ctx);
    swell(env.gain, t, attack, vel * level, end, 0.12);
    const low = filter(ctx, "lowpass", Math.min(hz * cutoffRatio, 3200), 0.6);
    chain(out, env, low);
    const lfo = oscillator(ctx, "sine", 5.3 + (h % 8) / 10, t, end + 0.2);
    const depth = gainNode(ctx, vibrato * hz);
    lfo.connect(depth);
    for (const cents of detunes) {
      const osc = oscillator(ctx, "sawtooth", hz, t, end + 0.2, cents);
      depth.connect(osc.frequency);
      osc.connect(gainNode(ctx, 1 / detunes.length)).connect(low);
    }
  };
}

/** A chant-like pad: a sawtooth through two vowel formants. */
const chant: Maker = (ctx, out, t, note, hz, vel) => {
  const end = t + note.length;
  const a = Math.min(1.4, note.length * 0.4);
  const env = gainNode(ctx);
  swell(env.gain, t, a, vel, end, a);
  env.connect(out);
  for (const [formant, level] of [[650, 1], [1080, 0.5]] as const) {
    const band = filter(ctx, "bandpass", formant, 3);
    const share = gainNode(ctx, level * 1.2);
    band.connect(share).connect(env);
    for (const cents of [-7, 6]) oscillator(ctx, "sawtooth", hz, t, end + a + 0.05, cents).connect(gainNode(ctx, 0.5)).connect(band);
  }
};

const piano: Maker = (ctx, out, t, note, hz, vel, h) => {
  const ring = Math.max(0.7, 2 - (note.pitch - 36) / 40);
  const end = t + ring;
  const low = filter(ctx, "lowpass", Math.min(hz * 6, 5000), 0.5);
  low.connect(out);
  ([[1, 1], [2, 0.45], [3, 0.2], [4, 0.1]] as const).forEach(([k, level]) => {
    const env = gainNode(ctx);
    strike(env.gain, t, vel * level, ring / (5.5 + k), end);
    oscillator(ctx, "sine", hz * k, t, end, k > 1 ? (h % 5) - 2 : 0).connect(env).connect(low);
  });
  const thump = gainNode(ctx);
  strike(thump.gain, t, vel * 0.1, 0.012, t + 0.1);
  noiseSource(ctx, t, t + 0.1, h).connect(filter(ctx, "lowpass", 1800)).connect(thump).connect(out);
};

const bass: Maker = (ctx, out, t, note, hz, vel, h) => {
  const end = t + note.length + 0.4;
  const low = filter(ctx, "lowpass", 600, 0.5);
  low.connect(out);
  const env = gainNode(ctx);
  strike(env.gain, t, vel, 0.2, end);
  env.connect(low);
  oscillator(ctx, "sine", hz, t, end).connect(env);
  oscillator(ctx, "triangle", hz * 2, t, end).connect(gainNode(ctx, 0.25)).connect(env);
  const thump = gainNode(ctx);
  strike(thump.gain, t, vel * 0.15, 0.015, t + 0.1);
  noiseSource(ctx, t, t + 0.1, h).connect(filter(ctx, "lowpass", 400)).connect(thump).connect(out);
};

const sub: Maker = (ctx, out, t, note, hz, vel) => {
  const end = t + note.length;
  const env = gainNode(ctx);
  swell(env.gain, t, 0.12, vel, end, 0.3);
  env.connect(out);
  oscillator(ctx, "sine", hz, t, end + 0.35).connect(env);
};

const arp: Maker = (ctx, out, t, _note, hz, vel) => {
  const end = t + 0.5;
  const env = gainNode(ctx);
  strike(env.gain, t, vel, 0.1, end);
  const low = filter(ctx, "lowpass", 2600, 0.5);
  chain(out, env, low);
  oscillator(ctx, "triangle", hz, t, end).connect(low);
  oscillator(ctx, "sine", hz * 2, t, end).connect(gainNode(ctx, 0.2)).connect(low);
};

/** A drum: a sine that sinks in pitch, plus a puff of low noise. */
function drumHead(from: number, to: number, tau: number, puff: number, level: number): Maker {
  return (ctx, out, t, _note, _hz, vel, h) => {
    const end = t + tau * 7;
    const env = gainNode(ctx);
    strike(env.gain, t, vel * level, tau, end);
    env.connect(out);
    const osc = oscillator(ctx, "sine", from, t, end);
    osc.frequency.exponentialRampToValueAtTime(to, t + 0.15);
    osc.connect(env);
    const skin = gainNode(ctx);
    strike(skin.gain, t, vel * puff, 0.02, t + 0.15);
    noiseSource(ctx, t, t + 0.15, h).connect(filter(ctx, "lowpass", 700)).connect(skin).connect(out);
  };
}

/** Shaken or brushed noise. */
function hiss(center: number, q: number, attack: number, length: number, level: number): Maker {
  return (ctx, out, t, _note, _hz, vel, h) => {
    const end = t + length;
    const env = gainNode(ctx);
    swell(env.gain, t, attack, vel * level, t + attack, length - attack);
    const head = chain(out, env, filter(ctx, "bandpass", center, q), filter(ctx, "lowpass", 6500));
    noiseSource(ctx, t, end + 0.05, h).connect(head);
  };
}

const click: Maker = (ctx, out, t, _note, _hz, vel) => {
  const env = gainNode(ctx);
  strike(env.gain, t, vel * 0.5, 0.012, t + 0.12);
  chain(out, env, filter(ctx, "lowpass", 4000));
  oscillator(ctx, "triangle", 1900, t, t + 0.12).connect(env);
};

const MAKERS: Record<Voice, Maker> = {
  frame: drumHead(110, 52, 0.17, 0.5, 1),
  hand: drumHead(210, 130, 0.1, 0.6, 0.8),
  rattle: hiss(3600, 0.9, 0.012, 0.22, 0.8),
  brush: hiss(4200, 0.6, 0.09, 0.4, 0.6),
  click,
  flute: wind(0.18, 0.12, 0.004, 0.09),
  recorder: wind(0.35, 0.05, 0, 0.05),
  fiddle: reed([-5, 5], 3, 0.006, 0.08, 0.5),
  concertina: reed([-4, 4], 2.2, 0, 0.04, 0.55),
  lyre: plucked(3, 0.997, 0.55, 1),
  lute: plucked(2.2, 0.994, 0.7, 1),
  piano,
  keys: fm(1, 1.6, 1.6, 0.8),
  bell: fm(3.5, 2.2, 3.5, 0.7),
  arp,
  drone: sustainedTone("sawtooth", [-8, 0, 8], 4, 500, 1.6, 1.6),
  pad: sustainedTone("sawtooth", [-10, -3, 4, 11], 3, 1400, 1.5, 1.8),
  chant,
  strings: sustainedTone("sawtooth", [-9, 9], 3, 2200, 0.9, 1.1),
  bass,
  sub,
};

/**
 * Plays one note on a bus, starting at `t`. Reads nothing from the page.
 * `scale` lets a mood change the loudness of the whole mix.
 */
export function playNote(ctx: Context, bus: Bus, note: Note, t: number, bar: number): void {
  const out = gainNode(ctx, GAIN[note.voice]);
  out.connect(bus.dry);
  const wet = WET[note.voice];
  if (wet) out.connect(gainNode(ctx, wet)).connect(bus.wet);
  const h = hash(bar, note.pitch, Math.floor(note.time * 1000));
  MAKERS[note.voice](ctx, out, t, note, frequency(note.pitch || 60), note.loudness, h);
}
