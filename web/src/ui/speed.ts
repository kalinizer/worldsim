import type { Speed } from "../contract";
import { element } from "./dom";

/** The four speed buttons and the Space shortcut. */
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
    element("rate").textContent = next === 0 ? "Paused" : `${next} year${next === 1 ? "" : "s"} / sec`;
    element("hint").textContent = next === 0 ? "Space to play" : "Space to pause";
  }
}
