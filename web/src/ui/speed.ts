import { SPEEDS, type Speed } from "../contract";
import { element } from "./dom";

/** Words for a speed, for the rate line. */
export function rateText(speed: Speed): string {
  if (speed === 0) return "Paused";
  if (speed < 1) return `1 year / ${Math.round(1 / speed)} sec`;
  return `${speed} year${speed === 1 ? "" : "s"} / sec`;
}

/** The next speed up or down the ladder, never pause. */
export function stepSpeed(speed: Speed, by: 1 | -1): Speed {
  const ladder = SPEEDS.filter((s) => s > 0);
  const at = Math.max(0, ladder.indexOf(speed));
  return ladder[Math.max(0, Math.min(ladder.length - 1, at + by))] ?? 1;
}

/** The speed buttons, Space to pause and the comma and period keys to step down and up. */
export class SpeedControl {
  #buttons = [...document.querySelectorAll<HTMLButtonElement>("button[data-speed]")];
  #speed: Speed = 0;
  #beforePause: Speed = 1;
  #enabled = false;
  #onChange: (speed: Speed) => void;

  constructor(onChange: (speed: Speed) => void) {
    this.#onChange = onChange;
    for (const button of this.#buttons) {
      button.addEventListener("click", () => this.set(Number(button.dataset.speed) as Speed));
    }
    // Space always means pause or play, even right after a button was clicked.
    // A focused button also reacts to Space, on key up in some browsers, so both are stopped.
    for (const type of ["keydown", "keyup"] as const) {
      window.addEventListener(type, (event) => {
        if (event.code !== "Space" || event.ctrlKey || event.altKey || event.metaKey) return;
        if (event.target instanceof HTMLInputElement) return;
        event.preventDefault();
        if (type === "keydown" && !event.repeat && this.#enabled) this.set(this.#speed === 0 ? this.#beforePause : 0);
      });
    }
    window.addEventListener("keydown", (event) => {
      if ((event.key !== "," && event.key !== ".") || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof HTMLInputElement || !this.#enabled) return;
      const from = this.#speed === 0 ? this.#beforePause : this.#speed;
      this.set(stepSpeed(from, event.key === "." ? 1 : -1));
    });
  }

  get speed(): Speed {
    return this.#speed;
  }

  enable(enabled: boolean): void {
    this.#enabled = enabled;
    for (const button of this.#buttons) button.disabled = !enabled;
  }

  set(next: Speed): void {
    if (next === 0 && this.#speed !== 0) this.#beforePause = this.#speed;
    this.#speed = next;
    this.#onChange(next);
    for (const button of this.#buttons) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === next));
    }
    element("rate").textContent = rateText(next);
    element("hint").textContent = next === 0 ? "Space to play" : "Space to pause";
  }
}
