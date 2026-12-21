// The live player: one audio context, made on the first click, a 100 ms timer on the audio clock.

import { buildMaster, LEVEL, type Master, Mixer } from "./music-engine";
import { type Mood } from "./music-score";

/** Plays music for one world. Nothing exists, not even the audio context, before `start`. */
/** A major chord around middle C, in hertz: C4, E4, G4, C5. */
const CHOIR_CHORD = [261.63, 329.63, 392.0, 523.25] as const;

export class Player {
  #ctx: AudioContext | null = null;
  #master: Master | null = null;
  #mixer: Mixer | null = null;
  #timer = 0;
  #stopping = 0;
  #hidden = false;
  #volume = 0.7;
  #wanted = { age: 0, mood: { war: 0, golden: false, disaster: false } as Mood };
  #thin = false;

  constructor(readonly seed: number) {}

  get running(): boolean {
    return this.#timer !== 0;
  }

  async start(volume: number): Promise<void> {
    window.clearTimeout(this.#stopping);
    this.#volume = volume;
    if (!this.#ctx) {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.#ctx = new Context();
      this.#master = buildMaster(this.#ctx, this.#ctx.destination, 0);
      this.#mixer = new Mixer(this.#ctx, this.#master, this.seed);
    }
    await this.#ctx.resume();
    this.#apply();
    this.#master?.level.gain.setTargetAtTime(this.#volume * LEVEL, this.#ctx.currentTime, 0.2);
    if (!this.#timer) this.#timer = window.setInterval(() => this.#tick(), 100);
  }

  /** Fades out, then stops the timer and suspends the context so nothing runs. */
  stop(): void {
    const ctx = this.#ctx;
    if (!ctx || !this.#timer) return;
    this.#master?.level.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    window.clearTimeout(this.#stopping);
    this.#stopping = window.setTimeout(() => {
      window.clearInterval(this.#timer);
      this.#timer = 0;
      void ctx.suspend();
    }, 600);
  }

  setVolume(volume: number): void {
    this.#volume = volume;
    if (this.#ctx && this.#master && this.#timer) this.#master.level.gain.setTargetAtTime(volume * LEVEL, this.#ctx.currentTime, 0.05);
  }

  /** What the world is like now. The mixer takes it up at the end of the section. */
  listen(age: number, mood: Mood, thin: boolean): void {
    this.#wanted = { age, mood };
    this.#thin = thin;
    this.#apply();
  }

  /** 1023: the music falls silent for a few seconds after a great collapse, then comes back. */
  hush(seconds: number): void {
    const ctx = this.#ctx;
    const level = this.#master?.level.gain;
    if (!ctx || !level || !this.#timer) return;
    const now = ctx.currentTime;
    level.cancelScheduledValues(now);
    level.setTargetAtTime(0, now, 0.15);
    level.setTargetAtTime(this.#volume * LEVEL, now + seconds, 0.8);
  }

  /** 1039: a soft swell of voices, a major chord sung up and let go, when a new faith is born. */
  choir(): void {
    const ctx = this.#ctx;
    if (!ctx || !this.#master || !this.#timer) return;
    const now = ctx.currentTime;
    for (const [i, freq] of CHOIR_CHORD.entries()) {
      const voice = ctx.createOscillator();
      voice.type = "triangle";
      voice.frequency.value = freq;
      voice.detune.value = (i - 1) * 6;
      const swell = ctx.createGain();
      swell.gain.value = 0;
      swell.gain.setTargetAtTime(0.06, now, 0.9);
      swell.gain.setTargetAtTime(0, now + 2.6, 0.9);
      voice.connect(swell).connect(this.#master.input);
      voice.start(now);
      voice.stop(now + 6);
    }
  }

  bell(): void {
    if (this.#ctx && this.#mixer && this.#timer) this.#mixer.bell(this.#ctx.currentTime);
  }

  /** A hidden page keeps playing for a while, with a longer look ahead because timers slow down. */
  setHidden(hidden: boolean): void {
    this.#hidden = hidden;
  }

  #apply(): void {
    if (!this.#mixer) return;
    this.#mixer.wanted = this.#wanted;
    this.#mixer.thin = this.#thin;
  }

  #tick(): void {
    if (this.#ctx && this.#mixer) this.#mixer.step(this.#ctx.currentTime, this.#hidden ? 1.5 : 0.3);
  }
}
