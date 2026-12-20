/** 1020: a soft two-note chime when a big moment is shown. Off until the watcher turns it up. */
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

/** Plays the chime on `ctx`. Each note fades in quickly and out over most of a second. */
export function playChime(ctx: BaseAudioContext, volume: number): void {
  if (volume <= 0) return;
  const now = ctx.currentTime;
  for (const [frequency, at] of CHIME_NOTES) {
    const tone = ctx.createOscillator();
    const level = ctx.createGain();
    tone.type = "sine";
    tone.frequency.value = frequency;
    level.gain.setValueAtTime(0, now + at);
    level.gain.linearRampToValueAtTime(0.18 * volume, now + at + 0.02);
    level.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.9);
    tone.connect(level).connect(ctx.destination);
    tone.start(now + at);
    tone.stop(now + at + 1);
  }
}

function safe(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
