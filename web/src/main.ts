import type { FromWorker, Speed, ToWorker } from "./contract";
import { readSeed } from "./seed";
import "./style.css";
import { splitYear } from "./year";

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id} in index.html`);
  return found;
}

const buttons = [...document.querySelectorAll<HTMLButtonElement>("button[data-speed]")];
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const send = (message: ToWorker) => worker.postMessage(message);

let speed: Speed = 0;
let speedBeforePause: Speed = 1;

function setSpeed(next: Speed): void {
  if (next === 0 && speed !== 0) speedBeforePause = speed;
  speed = next;
  send({ kind: "setSpeed", yearsPerSecond: next });
  for (const button of buttons) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.speed) === next));
  }
  element("rate").textContent = next === 0 ? "Paused" : `${next} year${next === 1 ? "" : "s"} / sec`;
  element("hint").textContent = next === 0 ? "Space to play" : "Space to pause";
}

function showError(message: string): void {
  const box = element("error");
  box.textContent = message;
  box.hidden = false;
  for (const button of buttons) button.disabled = true;
}

worker.onmessage = (event: MessageEvent<FromWorker>) => {
  const message = event.data;
  switch (message.kind) {
    case "ready":
      element("world-name").textContent = message.world.name;
      element("seed").textContent = `Seed ${message.world.seed}`;
      for (const button of buttons) button.disabled = false;
      break;
    case "frame": {
      const year = splitYear(message.changes.year);
      element("year").textContent = year.number;
      element("era").textContent = year.era;
      break;
    }
    case "civ":
      break; // The civ panel arrives in M3.
    case "error":
      showError(message.message);
      break;
  }
};
worker.onerror = (event) => showError(event.message || "The simulation worker stopped.");

for (const button of buttons) {
  button.addEventListener("click", () => setSpeed(Number(button.dataset.speed) as Speed));
}

// Space always means pause or play, even right after a speed button was clicked.
// A focused button would also react to Space, on key up in some browsers, so both are stopped.
for (const type of ["keydown", "keyup"] as const) {
  window.addEventListener(type, (event) => {
    if (event.code !== "Space" || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    if (type === "keydown" && !event.repeat && !buttons[0]?.disabled) {
      setSpeed(speed === 0 ? speedBeforePause : 0);
    }
  });
}

send({ kind: "init", seed: readSeed(location.search) });
