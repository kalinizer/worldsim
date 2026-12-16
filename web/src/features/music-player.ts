// The live player: one audio context, made on the first click, a 100 ms timer on the audio clock.

import { buildMaster, LEVEL, type Master, Mixer } from "./music-engine";
import { type Mood } from "./music-score";

/** Plays music for one world. Nothing exists, not even the audio context, before `start`. */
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
