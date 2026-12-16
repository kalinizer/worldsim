import type { FromWorker, ToWorker } from "./contract";
import { loadMapFonts } from "./fonts";
import { MapView } from "./map/view";
import { readSeed } from "./seed";
import "./style.css";
import { element } from "./ui/dom";
import { SpeedControl } from "./ui/speed";
import { setUpWorldBadge } from "./ui/world-badge";
import { splitYear } from "./year";

const seed = readSeed(location.search);
const fonts = loadMapFonts();
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const send = (message: ToWorker) => worker.postMessage(message);
const speed = new SpeedControl((yearsPerSecond) => send({ kind: "setSpeed", yearsPerSecond }));
let map: MapView | undefined;

function showError(message: string): void {
  const box = element("error");
  box.textContent = message;
  box.hidden = false;
  speed.enable(false);
}

async function start(message: Extract<FromWorker, { kind: "ready" }>): Promise<void> {
  const { world } = message;
  element("world-name").textContent = world.name;
  element("seed").textContent = `Seed ${world.seed}`;
  await fonts;
  map = await MapView.create(document.body, { ...message, width: world.width, height: world.height }, world.labels);
  speed.enable(true);
}

worker.onmessage = (event: MessageEvent<FromWorker>) => {
  const message = event.data;
  switch (message.kind) {
    case "ready":
      start(message).catch((error: unknown) => showError(`The map could not be drawn: ${String(error)}`));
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

element("zoom-in").addEventListener("click", () => map?.zoomBy(1));
element("zoom-out").addEventListener("click", () => map?.zoomBy(-1));
element("recenter").addEventListener("click", () => map?.recenter());

setUpWorldBadge(seed);
send({ kind: "init", seed });
