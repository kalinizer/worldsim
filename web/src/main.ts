import type { FromWorker, HistoryEvent, Lands, Settlement, ToWorker, WorldInfo } from "./contract";
import { ARROW_STEP, arrowPan, keyZoom } from "./ui/arrow-keys";
import { SidePanels, type Feature, type Place, type View, type World } from "./feature";
import { FEATURES } from "./features";
import { isAccessibilityShortcut } from "./features/accessibility-settings";
import { loadMapFonts } from "./fonts";
import { GodLink } from "./god-link";
import { takeLoad } from "./god-saves";
import { MapView, type MapMode } from "./map/view";
import { idSource, Requests } from "./requests";
import { freshHistorySeed, readSeed, seedsText } from "./seed";
import { seedWords } from "./seed-words";
import { readSettings, setRequested } from "./settings";
import { Store } from "./store";
import "./style.css";
import { AgeTrack } from "./ui/age-track";
import { Chronicle } from "./ui/chronicle";
import { CivPanel } from "./ui/civ-panel";
import { element, make } from "./ui/dom";
import { SpeedControl } from "./ui/speed";
import { ShortcutsPanel, nextMode } from "./ui/shortcuts";
import { plural } from "./ui/text";
import { Ticker } from "./ui/ticker";
import { Tooltip } from "./ui/tooltip";
import { setUpWorldBadge, showClimate } from "./ui/world-badge";
import { showAccessibilitySettings } from "./ui/world-settings";
import { splitYear } from "./year";
import { PageHistory, type Page, type PageKind } from "./ui/page-history";

type Ready = Extract<FromWorker, { kind: "ready" }>;
type Frame = Extract<FromWorker, { kind: "frame" }>;

/** The civ panel asks for fresh details this often while the years pass. */
const DETAIL_MS = 250;

const loaded = takeLoad(sessionStorage);
const seed = loaded?.seed ?? readSeed(location.search);
const asked = loaded ? (loaded.settings ?? {}) : readSettings(location.search);
// A new run of a map gets its own history seed unless one was given, so the same map plays out
// differently each time. Saves and share links carry it, so a history can still be replayed.
const settings = asked.history === undefined && !loaded ? { ...asked, history: freshHistorySeed() } : asked;
setRequested(settings);
const fonts = loadMapFonts();
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const send = (message: ToWorker) => worker.postMessage(message);

const store = new Store();
const ticker = new Ticker();
const ages = new AgeTrack();
const tooltip = new Tooltip();
const speed = new SpeedControl((yearsPerSecond) => {
  send({ kind: "setSpeed", yearsPerSecond });
  ticker.update(store, yearsPerSecond >= 25);
});
let map: MapView | undefined;
let chronicle: Chronicle | undefined;
let lands: Lands = {
  owner: new Uint16Array(0),
  population: new Uint32Array(0),
  faith: new Uint16Array(0),
  folk: new Uint16Array(0),
  state: new Uint8Array(0),
  development: new Uint8Array(0),
};
const features: Feature[] = [];
let god: GodLink | undefined;
/** Frames that came before the map was there, as happens when a saved game loads. */
const early: Frame[] = [];
/** A moment in the past that is shown instead of now, or null. */
let past: View | null = null;
let hovered: { id: number; at: { x: number; y: number } } | null = null;
/** The world on screen, once it is made. */
let info: WorldInfo | null = null;
/** Land under the pointer when no settlement is. */
let hoveredLand: { region: number; at: { x: number; y: number } } | null = null;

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
  person: (id) => openPerson(id),
  jump: (region) => map?.jumpTo(region, covered()),
  showEvent: (event) => showEvent(event),
  lands: () => lands,
});

function select(civ: number): void {
  if (civ && !walking) {
    pages.visit({ kind: "civ", id: civ });
    drawTrail();
  }
  if (civ) sidePanels.close();
  if (civ === selected) return;
  selected = civ;
  map?.select(civ);
  markOpen();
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

// ---- Features ----

const sidePanels = new SidePanels(() => {
  if (sidePanels.isOpen) select(0);
  markOpen();
});

/** Moves the map buttons aside while something is open on the right. */
function markOpen(): void {
  document.body.classList.toggle("civ-open", selected !== 0 || sidePanels.isOpen);
}

/** Requests of features count from here, so they never look like the civ panel's own. */
const featureRequestIds = idSource(1_000_000_001);
type CivDetail = Extract<FromWorker, { kind: "civ" }>["detail"];
type CityDetail = Extract<FromWorker, { kind: "city" }>["detail"];
const civRequests = new Requests<CivDetail>((requestId, id) => send({ kind: "getCiv", requestId, id }), featureRequestIds);
const cityRequests = new Requests<CityDetail>((requestId, id) => send({ kind: "getCity", requestId, id }), featureRequestIds);
type Ties = Extract<FromWorker, { kind: "ties" }>["ties"];
const tiesRequests = new Requests<Ties>((requestId, id) => send({ kind: "getTies", requestId, id }), featureRequestIds);
// 0160: what a region yields.
const goodsRequests = new Requests<string[]>((requestId, region) => send({ kind: "getRegionGoods", requestId, region }), featureRequestIds);

/**
 * A request the worker may never answer, or answers about another realm than
 * the one asked for, resolves null. Callers draw no detail instead of hanging.
 */
function nested<T extends { id: number } | null>(request: Promise<T>, id: number): Promise<T | null> {
  return request.catch(() => null).then((detail) => (detail && detail.id === id ? detail : null));
}

/** Rejects every pending detail and god request once the worker cannot answer them. */
function dropRequests(reason: string): void {
  civRequests.fail(reason);
  cityRequests.fail(reason);
  tiesRequests.fail(reason);
  goodsRequests.fail(reason);
  god?.fail(reason);
}

function addTool(label: string, key: string, path: string, press: () => void): HTMLButtonElement {
  const button = make("button", { type: "button", title: key ? `${label} (${key})` : label, "aria-label": label, "aria-pressed": "false" });
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 18 18");
  icon.setAttribute("aria-hidden", "true");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("d", path);
  icon.append(line);
  button.append(icon);
  button.addEventListener("click", press);
  element("tools").append(button);
  element("tools").hidden = false;
  return button;
}

function addMode(name: string, label: string): void {
  const button = make("button", { type: "button", "data-mode": name, "aria-pressed": "false" }, label);
  button.addEventListener("click", () => setMode(name));
  element("modes").append(button);
}

function now(): View {
  return { year: store.year, moment: store, lands, live: true };
}

/** Draws the present, or the moment in the past that the timeline picked. Land that changed hands
 * fades in when the present moves on by itself, and jumps when the watcher moves through time. */
function drawMap(moving = false): void {
  const view = past ?? now();
  map?.update(view.moment, view.lands, moving && !past ? speed.speed : 0);
  for (const feature of features) feature.draw?.(view);
}

function startFeatures(message: Ready, view: MapView): void {
  const world: World = {
    store,
    info: message.world,
    cells: { biome: message.biome, elevation: message.elevation, plate: message.plate, flags: message.flags, cellRegion: message.cellRegion },
    map: view,
    panels: sidePanels,
    addTool,
    addMode,
    openCiv: select,
    openCity: () => {},
    openRegion: () => {},
    openPerson: (id) => openPerson(id),
    showEvent,
    jumpTo: (region) => view.jumpTo(region, covered()),
    speed: () => speed.speed,
    setSpeed: (next) => speed.set(next),
    showPast: (moment) => {
      past = moment;
      document.body.classList.toggle("past", moment !== null);
      element("looking").hidden = moment === null;
      drawMap();
    },
    askCity: (id) => nested(cityRequests.ask(id), id),
    askCiv: (id) => nested(civRequests.ask(id), id),
    askTies: (id) => tiesRequests.ask(id).catch(() => null),
    askRegionGoods: (region) => goodsRequests.ask(region).catch(() => []),
    god: god!,
    loaded,
    pickPlace,
  };
  for (const setUp of FEATURES) features.push(setUp(world));
  // 0949, 0950: every page opened is remembered, for back, forward and the trail.
  const opens: Record<PageKind, (id: number) => void> = { civ: select, city: world.openCity, person: world.openPerson, region: world.openRegion };
  const remembered = (kind: PageKind) => (id: number) => {
    if (!walking && id) pages.visit({ kind, id });
    opens[kind](id);
    drawTrail();
  };
  world.openCity = remembered("city");
  world.openPerson = remembered("person");
  world.openRegion = remembered("region");
  openPage = (page) => {
    walking = true;
    try {
      opens[page.kind](page.id);
    } finally {
      walking = false;
    }
    drawTrail();
  };
  openCity = (id) => world.openCity(id);
  openRegion = (region) => world.openRegion(region);
  openPerson = (id) => world.openPerson(id);
}

// ---- Back, forward and the trail of pages (0949, 0950) ----

const pages = new PageHistory();
let walking = false;
let openPage: (page: Page) => void = () => {};
const trail = make("nav", { class: "panel page-trail", "aria-label": "Pages you came through", hidden: "" });
element("tools").after(trail);

function pageName(page: Page): string {
  switch (page.kind) {
    case "civ":
      return store.civs.get(page.id)?.name ?? "A realm";
    case "city":
      return store.settlements.get(page.id)?.name ?? "A town";
    case "person":
      return store.persons.get(page.id)?.name ?? "Someone";
    case "region":
      return info?.regions[page.id - 1]?.name ?? "A place";
  }
}

function drawTrail(): void {
  const shown = pages.trail(4);
  trail.hidden = shown.length < 2;
  if (trail.hidden) return;
  const start = pages.trailStart(4);
  const back = make("button", { type: "button", class: "chip", title: "Back (Alt + left arrow)", "aria-label": "Back" }, "‹");
  back.disabled = !pages.canBack;
  back.addEventListener("click", () => walk(-1));
  const forward = make("button", { type: "button", class: "chip", title: "Forward (Alt + right arrow)", "aria-label": "Forward" }, "›");
  forward.disabled = !pages.canForward;
  forward.addEventListener("click", () => walk(1));
  const crumbs = shown.map((page, i) => {
    const crumb = make("button", { type: "button", class: "crumb" }, pageName(page));
    if (i === shown.length - 1) crumb.setAttribute("aria-current", "page");
    else crumb.addEventListener("click", () => {
      const to = pages.jump(start + i);
      if (to) openPage(to);
    });
    return crumb;
  });
  trail.replaceChildren(back, forward, ...crumbs);
}

function walk(by: 1 | -1): void {
  const to = by < 0 ? pages.back() : pages.forward();
  if (to) openPage(to);
}

window.addEventListener("keydown", (event) => {
  if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  event.preventDefault();
  walk(event.key === "ArrowLeft" ? -1 : 1);
});

let openCity: (id: number) => void = () => {};
let openRegion: (region: number) => void = () => {};
let openPerson: (id: number) => void = () => {};

// ---- Picking a place ----

let picking: ((place: Place | null) => void) | null = null;

function pickPlace(prompt: string): Promise<Place | null> {
  picking?.(null);
  element("pick-text").textContent = prompt;
  element("pick-hint").hidden = false;
  element("map").classList.add("picking");
  return new Promise((resolve) => {
    picking = (place) => {
      picking = null;
      element("pick-hint").hidden = true;
      element("map").classList.remove("picking");
      resolve(place);
    };
  });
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
  const civ = (sidePanels.current ?? element("civ-panel")).getBoundingClientRect();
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

/** Remembered for the next visit. */
const DEEP_KEY = "land-3d";

function wantsDeep(): boolean {
  try {
    return localStorage.getItem(DEEP_KEY) !== "off";
  } catch {
    return true;
  }
}

function setDeep(on: boolean): void {
  map?.setDeep(on);
  element("deep").setAttribute("aria-pressed", String(on));
  try {
    localStorage.setItem(DEEP_KEY, on ? "on" : "off");
  } catch {
    // Without storage the choice lasts until the page closes.
  }
}

function showTooltip(): void {
  const settlement: Settlement | undefined = hovered ? store.standing.get(hovered.id) : undefined;
  if (hovered && settlement) tooltip.show(settlement, hovered.at, store);
  else if (hoveredLand && info) {
    const name = info.regions[hoveredLand.region - 1]?.name ?? "";
    const view = past ?? now();
    tooltip.showRegion(hoveredLand.region, name, view.lands, hoveredLand.at, store);
  } else tooltip.hide();
}

async function start(message: Ready): Promise<void> {
  const world: WorldInfo = message.world;
  info = world;
  element("world-name").textContent = world.name;
  element("seed").textContent = seedsText(world.seed, world.settings?.history);
  element("seed").title = `Map seed in words: ${seedWords(world.seed)}`;
  document.title = `${world.name} · World history sim`;
  await fonts;
  map = await MapView.create(document.body, { ...message, width: world.width, height: world.height }, world, store, {
    hover: (settlement, at, region) => {
      hovered = settlement && { id: settlement.id, at };
      hoveredLand = !settlement && region ? { region, at } : null;
      showTooltip();
    },
    pick: (civ, settlement, region) => {
      if (picking) {
        if (region) picking({ region, civ });
        return;
      }
      // 0937: a click on land of no realm, or a second click on the realm already shown, opens that land.
      const again = civ !== 0 && civ === selected && !settlement;
      if (region && !settlement && (civ === 0 || again)) return openRegion(region);
      select(civ);
      if (settlement) openCity(settlement.id);
    },
  });
  if (import.meta.env.DEV) Object.assign(window, { map, store });
  if (map.canGoDeep) setDeep(wantsDeep());
  else element("deep").hidden = true;
  chronicle = new Chronicle(store, ["", ...world.regions.map((region) => region.name)], showEvent, () => openChronicle(false), `${world.seed}-${world.settings?.history ?? world.seed}`);
  god = new GodLink(message.setup, world.seed, send);
  god.acts = loaded?.acts ?? [];
  const first = await nextFrame();
  takeIn(first);
  startFeatures(message, map);
  for (const feature of features) feature.frame?.(null, now());
  // A saved game comes as hundreds of quiet frames. The page takes a breath between them.
  for (let count = 1, quiet = first.quiet; quiet; count++) {
    const frame = await nextFrame();
    takeIn(frame);
    for (const feature of features) feature.frame?.(frame.changes, now());
    quiet = frame.quiet;
    if (count % 25 === 0) {
      showStatus();
      await pause(0);
    }
  }
  started = true;
  showStatus();
  drawMap();
  whenDrawn(() => send({ kind: "drawn" }));
  speed.enable(true);
}

let started = false;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function nextFrame(): Promise<Frame> {
  for (;;) {
    const frame = early.shift();
    if (frame) return frame;
    await pause(10);
  }
}

function takeIn(frame: Frame): void {
  store.apply(frame.changes);
  civPanel.tick();
  lands = frame.lands;
  god!.frame = frame.god;
  god!.skipping = frame.skipping || frame.quiet;
}

function showFrame(frame: Frame): void {
  if (!started) {
    early.push(frame);
    return;
  }
  const { changes } = frame;
  takeIn(frame);
  showStatus();
  for (const feature of features) feature.frame?.(changes, now());
  if (!past) drawMap(true);
  if (map && !past) for (const event of changes.events) if (event.major) map.mark(event);
  if (hovered) showTooltip();
  if (selected && performance.now() - askedAt > DETAIL_MS) askForDetail();
  whenDrawn(() => send({ kind: "drawn" }));
}

/** Year, ages, climate and news. */
function showStatus(): void {
  const year = splitYear(store.year);
  element("year").textContent = year.number;
  element("era").textContent = year.era;
  const realms = store.realms().length;
  element("civ-count").textContent = realms ? plural(realms, "civilization") : "Only tribes";
  ages.update(store);
  showClimate(store);
  ticker.update(store, speed.speed >= 25);
  chronicle?.update();
}

/** Calls back once the browser has shown the next picture, or at once when nobody is looking. */
function whenDrawn(then: () => void): void {
  if (document.hidden) return then();
  let waiting = true;
  const done = () => {
    if (!waiting) return;
    waiting = false;
    document.removeEventListener("visibilitychange", done);
    then();
  };
  document.addEventListener("visibilitychange", done);
  // The map draws in this frame. The one after it only comes when that picture is out.
  requestAnimationFrame(() => requestAnimationFrame(done));
}

worker.onmessage = (event: MessageEvent<FromWorker>) => {
  const message = event.data;
  if (god?.receive(message)) return;
  switch (message.kind) {
    case "ready":
      start(message).catch((error: unknown) => showError(`The map could not be drawn: ${String(error)}`));
      break;
    case "frame":
      showFrame(message);
      break;
    case "civ":
      if (!civRequests.answer(message.requestId, message.detail)) showDetail(message);
      break;
    case "city":
      cityRequests.answer(message.requestId, message.detail);
      break;
    case "ties":
      tiesRequests.answer(message.requestId, message.ties);
      break;
    case "regionGoods":
      goodsRequests.answer(message.requestId, message.goods);
      break;
    case "error":
      dropRequests(message.message || "The core reported an error.");
      showError(message.message);
      break;
  }
};
worker.onerror = (event) => {
  const message = event.message || "The simulation worker stopped.";
  dropRequests(message);
  showError(message);
};
// A worker that fails to load or is replaced never gets as far as reporting an error message.
worker.addEventListener("error", () => dropRequests("The simulation worker failed."));
worker.addEventListener("messageerror", () => dropRequests("The simulation worker sent an unreadable message."));

// ---- Controls ----

element("zoom-in").addEventListener("click", () => map?.zoomBy(1));
element("zoom-out").addEventListener("click", () => map?.zoomBy(-1));
const setShot = (on: boolean): void => {
  document.body.classList.toggle("shot", on);
};
element("shot").addEventListener("click", () => setShot(!document.body.classList.contains("shot")));
element("deep").addEventListener("click", () => setDeep(element("deep").getAttribute("aria-pressed") !== "true"));
element("recenter").addEventListener("click", () => map?.recenter());
element("pick-cancel").addEventListener("click", () => picking?.(null));
element("open-log").addEventListener("click", () => openChronicle(true));
for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-mode]")) {
  button.addEventListener("click", () => setMode(button.dataset.mode as MapMode));
}

const shortcuts = new ShortcutsPanel();

window.addEventListener("keydown", (event) => {
  const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement;
  if (!typing && isAccessibilityShortcut(event)) {
    event.preventDefault();
    showAccessibilitySettings();
    return;
  }
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === "Escape") {
    if (event.defaultPrevented) return;
    if (shortcuts.isOpen) shortcuts.close();
    else if (picking) picking(null);
    else if (chronicle?.isOpen) openChronicle(false);
    else if (sidePanels.isOpen) sidePanels.close();
    else select(0);
  } else if (typing) {
    return;
  } else if (event.key === "/") {
    event.preventDefault();
    openChronicle(true);
    chronicle?.focusSearch();
  } else if (event.key === "h" || event.key === "H") {
    openChronicle(!chronicle?.isOpen);
  } else if (event.key === "u" || event.key === "U") {
    setShot(!document.body.classList.contains("shot"));
  } else if (arrowPan(event.key) && (event.target === document.body || event.target instanceof HTMLCanvasElement)) {
    // 1267: the camera moves with the arrow keys, faster with Shift; + and - zoom.
    event.preventDefault();
    const [dx, dy] = arrowPan(event.key, ARROW_STEP * (window.devicePixelRatio || 1), event.shiftKey)!;
    map?.camera.pan(dx, dy);
    map?.relabel();
  } else if (keyZoom(event.key)) {
    map?.zoomBy(keyZoom(event.key)!);
  } else if (event.key === "?") {
    shortcuts.toggle();
  } else if (event.key === "v" || event.key === "V") {
    const modes = [...document.querySelectorAll<HTMLButtonElement>("#modes button[data-mode]")].map((button) => button.dataset.mode!);
    const current = document.querySelector<HTMLButtonElement>('#modes button[data-mode][aria-pressed="true"]')?.dataset.mode ?? "political";
    const next = nextMode(modes, current, event.shiftKey ? -1 : 1);
    if (next) setMode(next as MapMode);
  } else {
    features.some((feature) => feature.key?.(event.key.toLowerCase()));
  }
});

setUpWorldBadge({ seed, settings });
send(loaded ? { kind: "init", seed, settings, past: { year: loaded.year, acts: loaded.acts } } : { kind: "init", seed, settings });
