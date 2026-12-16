import type { FromWorker, HistoryEvent, Settlement, ToWorker, WorldInfo } from "./contract";
import { loadMapFonts } from "./fonts";
import { MapView, type MapMode } from "./map/view";
import { readSeed } from "./seed";
import { Store } from "./store";
import "./style.css";
import { AgeTrack } from "./ui/age-track";
import { Chronicle } from "./ui/chronicle";
import { CivPanel } from "./ui/civ-panel";
import { element } from "./ui/dom";
import { SpeedControl } from "./ui/speed";
import { plural } from "./ui/text";
import { Ticker } from "./ui/ticker";
import { Tooltip } from "./ui/tooltip";
import { setUpWorldBadge } from "./ui/world-badge";
import { splitYear } from "./year";

type Ready = Extract<FromWorker, { kind: "ready" }>;

/** The civ panel asks for fresh details this often while the years pass. */
const DETAIL_MS = 250;

const seed = readSeed(location.search);
const fonts = loadMapFonts();
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const send = (message: ToWorker) => worker.postMessage(message);

const store = new Store();
const ticker = new Ticker();
const ages = new AgeTrack();
const tooltip = new Tooltip();
const speed = new SpeedControl((yearsPerSecond) => {
  send({ kind: "setSpeed", yearsPerSecond });
  ticker.update(store, yearsPerSecond === 25);
});
let map: MapView | undefined;
let chronicle: Chronicle | undefined;
let owners: Uint16Array = new Uint16Array(0);
let hovered: { id: number; at: { x: number; y: number } } | null = null;

function showError(message: string): void {
  const box = element("error");
  box.textContent = message;
  box.hidden = false;
  speed.enable(false);
}

// ---- Civ panel ----

let selected = 0;
let requestId = 0;
let askedAt = 0;

const civPanel = new CivPanel(store, {
  close: () => select(0),
  select,
  fullHistory: (civ) => openChronicle(true, civ),
  jump: (region) => map?.jumpTo(region, covered()),
});

function select(civ: number): void {
  if (civ === selected) return;
  selected = civ;
  map?.select(civ);
  document.body.classList.toggle("civ-open", civ !== 0);
  if (civ === 0) civPanel.close();
  else askForDetail();
}

function askForDetail(): void {
  askedAt = performance.now();
  send({ kind: "getCiv", requestId: ++requestId, id: selected });
}

function showDetail(message: Extract<FromWorker, { kind: "civ" }>): void {
  const civ = store.civs.get(selected);
  if (message.requestId !== requestId || !message.detail || !civ || message.detail.id !== selected) return;
  if (element("civ-panel").hidden) civPanel.open();
  civPanel.show(civ, message.detail);
}

// ---- Chronicle ----

function openChronicle(show: boolean, civ?: number): void {
  if (!chronicle) return;
  const hadFocus = element("chronicle").contains(document.activeElement);
  if (show) chronicle.open(civ);
  else chronicle.close();
  element("ticker").hidden = show;
  if (!show && hadFocus) element("open-log").focus({ preventScroll: true });
}

function showEvent(event: HistoryEvent): void {
  map?.jumpTo(event.region, covered());
  map?.mark(event);
}

/** How much of the map the open panels hide on each side, in page pixels. */
function covered(): { left: number; right: number } {
  const log = element("chronicle").getBoundingClientRect();
  const civ = element("civ-panel").getBoundingClientRect();
  const free = window.innerWidth - log.width - civ.width;
  if (free < 200) return { left: 0, right: 0 };
  return { left: log.width, right: civ.width };
}

// ---- Map ----

function setMode(mode: MapMode): void {
  map?.setMode(mode);
  for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-mode]")) {
    button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
  }
}

function showTooltip(): void {
  const settlement: Settlement | undefined = hovered ? store.standing.get(hovered.id) : undefined;
  if (hovered && settlement) tooltip.show(settlement, hovered.at, store);
  else tooltip.hide();
}

async function start(message: Ready): Promise<void> {
  const world: WorldInfo = message.world;
  element("world-name").textContent = world.name;
  element("seed").textContent = `Seed ${world.seed}`;
  document.title = `${world.name} · World history sim`;
  await fonts;
  map = await MapView.create(document.body, { ...message, width: world.width, height: world.height }, world, {
    hover: (settlement, at) => {
      hovered = settlement && { id: settlement.id, at };
      showTooltip();
    },
    pick: select,
  });
  chronicle = new Chronicle(store, ["", ...world.regions.map((region) => region.name)], showEvent, () => openChronicle(false));
  map.update(store, owners);
  speed.enable(true);
}

function showFrame({ changes, regionOwner }: Extract<FromWorker, { kind: "frame" }>): void {
  store.apply(changes);
  owners = regionOwner;
  const year = splitYear(store.year);
  element("year").textContent = year.number;
  element("era").textContent = year.era;
  const realms = store.realms().length;
  element("civ-count").textContent = realms ? plural(realms, "civilization") : "Only tribes";
  ages.update(store);
  ticker.update(store, speed.speed === 25);
  chronicle?.update();
  map?.update(store, owners);
  if (map) for (const event of changes.events) if (event.major) map.mark(event);
  if (hovered) showTooltip();
  if (selected && performance.now() - askedAt > DETAIL_MS) askForDetail();
}

worker.onmessage = (event: MessageEvent<FromWorker>) => {
  const message = event.data;
  switch (message.kind) {
    case "ready":
      start(message).catch((error: unknown) => showError(`The map could not be drawn: ${String(error)}`));
      break;
    case "frame":
      showFrame(message);
      break;
    case "civ":
      showDetail(message);
      break;
    case "error":
      showError(message.message);
      break;
  }
};
worker.onerror = (event) => showError(event.message || "The simulation worker stopped.");

// ---- Controls ----

element("zoom-in").addEventListener("click", () => map?.zoomBy(1));
element("zoom-out").addEventListener("click", () => map?.zoomBy(-1));
element("recenter").addEventListener("click", () => map?.recenter());
element("open-log").addEventListener("click", () => openChronicle(true));
for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-mode]")) {
  button.addEventListener("click", () => setMode(button.dataset.mode as MapMode));
}

window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const typing = event.target instanceof HTMLInputElement;
  if (event.key === "Escape") {
    if (event.defaultPrevented) return;
    if (chronicle?.isOpen) openChronicle(false);
    else select(0);
  } else if (typing) {
    return;
  } else if (event.key === "/") {
    event.preventDefault();
    openChronicle(true);
    chronicle?.focusSearch();
  } else if (event.key === "h" || event.key === "H") {
    openChronicle(!chronicle?.isOpen);
  }
});

setUpWorldBadge(seed);
send({ kind: "init", seed });
