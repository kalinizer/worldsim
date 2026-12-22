/**
 * 1020: a soft two-note chime when a big moment is shown, and other short sound cues: a
 * fanfare for a new age (1024), a low horn when great powers go to war and bells for a new
 * ruler of a great realm (1018), and a tolling bell when a sickness spreads (1029). All off
 * until the watcher turns them up.
 */
export const CHIME_KEY = "alert-chime-volume";

/** Saved volume, 0 to 1. Anything broken reads as off. */
export function loadChime(storage: Pick<Storage, "getItem"> | null = safe()): number {
  const value = Number(storage?.getItem(CHIME_KEY) ?? "0");
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

export function saveChime(volume: number, storage: Pick<Storage, "setItem"> | null = safe()): void {
  try {
    storage?.setItem(CHIME_KEY, String(volume));
  } catch {
    // Storage blocked: the volume lasts until the page closes.
  }
}

/** The two notes, a rising fourth, with when each starts in seconds. */
export const CHIME_NOTES: readonly (readonly [number, number])[] = [
  [659.25, 0],
  [880, 0.14],
];

export type Cue = "chime" | "fanfare" | "horn" | "bells" | "toll" | "click" | "grow" | "rumble" | "clash";

/** Each note of a cue: pitch in hertz, start in seconds, length in seconds, wave and level. */
interface Note {
  frequency: number;
  at: number;
  length: number;
  wave: OscillatorType;
  level: number;
}

const note = (frequency: number, at: number, length = 0.9, wave: OscillatorType = "sine", level = 0.18): Note => ({ frequency, at, length, wave, level });

export const CUES: Readonly<Record<Cue, readonly Note[]>> = {
  chime: CHIME_NOTES.map(([f, at]) => note(f, at)),
  // A rising major triad, then the octave.
  fanfare: [note(523.25, 0, 0.5, "triangle", 0.14), note(659.25, 0.16, 0.5, "triangle", 0.14), note(783.99, 0.32, 0.5, "triangle", 0.14), note(1046.5, 0.5, 1.2, "triangle", 0.16)],
  // One low, long note with a soft edge.
  horn: [note(110, 0, 1.6, "sawtooth", 0.07), note(164.81, 0.05, 1.5, "triangle", 0.08)],
  // Three bell strikes, each with a bright partial.
  bells: [0, 0.45, 0.9].flatMap((at) => [note(392, at, 1.4, "sine", 0.14), note(392 * 2.76, at, 0.6, "sine", 0.05)]),
  // 1029: a slow, low bell tolling for a sickness that spreads.
  // 1019: a very short, quiet tick for a pressed button.
  click: [note(1760, 0, 0.04, "sine", 0.05)],
  // 0790: a distant rumble for a great quake or eruption: two low, rough tones that die away slowly.
  rumble: [note(41.2, 0, 2.2, "sawtooth", 0.06), note(55, 0.12, 1.9, "triangle", 0.09), note(46.25, 0.5, 1.6, "sine", 0.08)],
  // 0262: a very quiet rising pluck when a town grows into a city or a city into a bigger one.
  grow: [note(523.25, 0, 0.35, "sine", 0.05), note(783.99, 0.09, 0.45, "sine", 0.04)],
  toll: [0, 1.1, 2.2].flatMap((at) => [note(146.83, at, 1.8, "sine", 0.16), note(146.83 * 2.4, at, 0.8, "sine", 0.04)]),
  // 1017: steel on steel when the camera is close on a battle: quick bright knocks over a low drum.
  clash: [note(98, 0, 0.5, "triangle", 0.08), ...[0.05, 0.21, 0.34, 0.52].flatMap((at, i) => [note(2093 + 140 * i, at, 0.09, "square", 0.025), note(3136 - 90 * i, at + 0.01, 0.07, "sine", 0.03)])],
};

/** 1017: whether a battle this year is close in view, from each battle's place on the page. */
export function battleInView(spots: readonly { x: number; y: number }[], zoom: number, width: number, height: number, slowdown: (zoom: number, at: { x: number; y: number }, w: number, h: number) => number): boolean {
  return spots.some((spot) => slowdown(zoom, spot, width, height) > 1);
}

/** 1029: whether a sickness has spread enough to toll: from none to some, or to this many more lands. */
export const TOLL_SPREAD = 8;
export const tolls = (before: number, now: number): boolean => (before === 0 && now > 0) || now - before >= TOLL_SPREAD;

/** At most one cue in this many milliseconds, so a busy year does not ring like a belfry. */
export const CUE_GAP_MS = 2500;

/** Plays a cue on `ctx`. Each note fades in quickly and dies away. */
export function playCue(ctx: BaseAudioContext, cue: Cue, volume: number): void {
  if (volume <= 0) return;
  const now = ctx.currentTime;
  for (const { frequency, at, length, wave, level } of CUES[cue]) {
    const tone = ctx.createOscillator();
    const gain = ctx.createGain();
    tone.type = wave;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, now + at);
    gain.gain.linearRampToValueAtTime(level * volume, now + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
    tone.connect(gain).connect(ctx.destination);
    tone.start(now + at);
    tone.stop(now + at + length + 0.1);
  }
}

/** The chime for a big moment. */
export const playChime = (ctx: BaseAudioContext, volume: number): void => playCue(ctx, "chime", volume);

function safe(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** 0262: the size a settlement must reach for its growth to be heard: a city or bigger. */
export const GROW_SIZE = 5;

/** 0262: settlements that just grew to city size or beyond, given the sizes known before. Updates `known`. */
export function grownCities(settlements: readonly { id: number; size: number; endedYear: number | null }[], known: Map<number, number>): number[] {
  const out: number[] = [];
  for (const { id, size, endedYear } of settlements) {
    const before = known.get(id);
    known.set(id, size);
    if (endedYear === null && before !== undefined && size > before && size >= GROW_SIZE) out.push(id);
  }
  return out;
}

const DISASTER = 6;
const SHAKE = /quake|erupt|volcano|shak|shook|ground split|woke|great wave/i;
// Lower case only, so a place called Ash does not rumble.
const ASH = /[Ff]ire and ash|ash fell|in ash\b/;

/** 0790: whether a year's events hold a big quake or eruption worth a rumble. */
export const rumbles = (events: readonly { type: number; major: boolean; text: string }[]): boolean => events.some((e) => e.type === DISASTER && e.major && (SHAKE.test(e.text) || ASH.test(e.text)));
