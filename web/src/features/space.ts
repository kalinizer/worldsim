import { SITE, type Site } from "../contract";
import type { Feature, View, World } from "../feature";
import { make, refill } from "../ui/dom";
import "./space.css";
import { civColors, renderScene } from "./space-paint";
import { isSpaceKind, rowsOf, SCALE, SCENE_H, SCENE_W, summaryOf, upIn } from "./space-logic";
import { Sky } from "./space-sky";

const ICON = "M9 6.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6zM3 12.5C1.8 10 5.5 5.6 11.5 3.8M15 5.5c1.2 2.5-2.5 6.9-8.5 8.7";
const CELEBRATED: readonly number[] = [SITE.satellite, SITE.moonBase, SITE.marsColony, SITE.colonyShip];
const GLOW_MS = 6000;
const FRESH_SHIP_YEARS = 30;

/** The sky panel and the satellites on the map. */
export function setUp(world: World): Feature {
  const { store, map } = world;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const demo = new URLSearchParams(location.search).get("space");
  if (demo) makeDemo(world, demo);

  let open = false;
  let userClosed = false;
  let autoOpened = false;
  let tool: HTMLButtonElement | null = null;
  let view: View = { year: store.year, moment: store, lands: undefined as never, live: true };
  let up: Site[] = [];
  let signature = "";
  let clock = 0;
  let last = 0;
  let glowTimer = 0;
  let running = false;
  let lastWork = 0;
  const celebrated = new Set<number>();
  const seenAt = new Map<number, number>();
  const sky = new Sky(world);

  // ---- The panel ----
  const canvas = make("canvas", { id: "sky-scene", width: String(SCENE_W), height: String(SCENE_H), role: "img" });
  canvas.style.width = `${SCENE_W * SCALE}px`;
  canvas.style.height = `${SCENE_H * SCALE}px`;
  const list = make("ul", { class: "sky-list", "aria-label": "What is in space" });
  const close = make("button", { type: "button", class: "close", "aria-label": "Close the sky" }, "×");
  const panel = make(
    "section",
    { id: "sky-panel", class: "panel", "aria-label": "The sky", hidden: true },
    make("header", {}, make("h2", {}, "The sky"), close),
    canvas,
    list,
  );
  document.body.append(panel);
  const context = canvas.getContext("2d");

  const civName = (id: number): string => store.civs.get(id)?.name ?? "an unknown realm";
  const moving = (): boolean => world.speed() > 0 && view.live && !still.matches;

  function advance(): void {
    const now = performance.now();
    if (last) clock += Math.min(now - last, 250) / 1000;
    last = now;
  }

  function paintScene(): void {
    if (!context || panel.hidden) return;
    const pixels = renderScene({
      sites: up,
      year: view.year,
      t: clock,
      seconds: (id) => (view.live ? (seenAt.has(id) ? clock - seenAt.get(id)! : Infinity) : null),
      colors: (civ) => civColors(store.civs.get(civ)?.color ?? 0),
    });
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), SCENE_W, SCENE_H), 0, 0);
  }

  function setOpen(next: boolean): void {
    open = next;
    if (next) userClosed = false;
    else userClosed = true;
    render();
  }

  function render(): void {
    up = upIn(store.sites.values(), view.year);
    for (const site of up) {
      if (site.kind === SITE.colonyShip && view.live && !seenAt.has(site.id)) {
        seenAt.set(site.id, view.year - site.builtYear < FRESH_SHIP_YEARS ? clock : -1e9);
      }
    }
    const rows = rowsOf(up, view.year, civName);
    const shown = open && up.length > 0;
    panel.hidden = !shown;
    tool?.setAttribute("aria-pressed", String(shown));
    const next = rows.map((row) => `${row.key}|${row.text}`).join("\n") + `|${up.map((site) => site.id).join()}`;
    if (next !== signature) {
      signature = next;
      canvas.setAttribute("aria-label", summaryOf(rows));
      refill(
        list,
        ...rows.map((row) => {
          const button = make(
            "button",
            { type: "button", "data-key": row.key, title: `Open ${civName(row.civ)}` },
            ...(row.note
              ? [row.note, make("small", {}, row.before, make("em", {}, row.name), row.after)]
              : row.name
                ? [row.before, make("em", {}, row.name), row.after]
                : [row.before]),
          );
          button.addEventListener("click", () => world.openCiv(row.civ));
          return make("li", {}, button);
        }),
      );
    }
    paintScene();
    sky.set(up.filter((site) => site.kind === SITE.satellite));
    placeSky();
    startSky();
  }

  // ---- The map ----
  const skyVisible = (): boolean => (map.mode === "political" || map.mode === "terrain") && !still.matches;

  function placeSky(): void {
    sky.show(skyVisible());
    sky.place(clock);
  }

  function step(now: number): boolean {
    if (!moving() || !skyVisible() || sky.count === 0) {
      running = false;
      last = 0;
      return false;
    }
    if (now - lastWork < 100) return true;
    lastWork = now;
    advance();
    sky.place(clock);
    return true;
  }

  function startSky(): void {
    if (running || !moving() || !skyVisible() || sky.count === 0) return;
    running = true;
    lastWork = 0;
    last = 0;
    map.animate(step);
  }

  map.onMode(() => {
    placeSky();
    startSky();
  });

  // The scene has its own clock tick, ten times a second at most, and only while it shows and the sim runs.
  setInterval(() => {
    if (panel.hidden || !moving()) {
      if (!running) last = 0;
      return;
    }
    if (!running) advance();
    paintScene();
  }, 100);

  function glow(): void {
    panel.classList.add("glow");
    clearTimeout(glowTimer);
    glowTimer = window.setTimeout(() => panel.classList.remove("glow"), GLOW_MS);
  }

  function ensureTool(): void {
    if (tool || ![...store.sites.values()].some((site) => site.kind === SITE.satellite && site.builtYear <= store.year)) return;
    tool = world.addTool("Space", "o", ICON, () => setOpen(!(open && !panel.hidden)));
    tool.setAttribute("aria-pressed", "false");
  }

  close.addEventListener("click", () => setOpen(false));
  if (demo) glow();

  return {
    frame(changes, now) {
      view = now;
      if (!changes) {
        for (const site of store.sites.values()) if (isSpaceKind(site.kind) && site.builtYear <= now.year) celebrated.add(site.kind);
      } else {
        for (const site of changes.sites) {
          if (!CELEBRATED.includes(site.kind) || celebrated.has(site.kind) || site.builtYear > changes.year) continue;
          celebrated.add(site.kind);
          glow();
        }
      }
      ensureTool();
      if (tool && !autoOpened && !userClosed && now.live && innerWidth >= 960) {
        autoOpened = true;
        open = true;
      }
    },
    draw(next) {
      view = next;
      render();
    },
    key(key) {
      if (key !== "o" || !tool) return false;
      tool.click();
      return true;
    },
  };
}

/** `?space=early`, `middle` or `late` fills the sky with made-up records, to look at the pictures. */
function makeDemo(world: World, which: string): void {
  const { store } = world;
  const civs = [...store.civs.keys()].slice(0, 5);
  if (civs.length === 0) return;
  const year = store.year;
  civs.forEach((civ, i) => {
    const found = store.civs.get(civ);
    if (found) store.civs.set(civ, { ...found, color: i * 2 + 1 });
  });
  const owner = (i: number) => civs[i % civs.length]!;
  let id = 8000;
  const add = (kind: number, name: string, age: number, civ: number) => {
    store.sites.set(++id, { id, kind, name, civ: owner(civ), region: 1, x: 0, y: 0, points: [], builtYear: year - age, endedYear: null });
  };
  const sats = which === "early" ? 3 : which === "middle" ? 9 : 26;
  for (let i = 0; i < sats; i++) add(SITE.satellite, `Sat ${i}`, which === "early" ? 2 : 6 + i, i);
  if (which === "early") return;
  add(SITE.station, "Lantern", 12, 1);
  add(SITE.moonBase, "Haven", which === "middle" ? 25 : 140, 0);
  if (which === "middle") return;
  add(SITE.station, "Orrery", 30, 2);
  add(SITE.moonBase, "Quiet Harbor", 45, 3);
  add(SITE.marsColony, "Red Landing", 120, 1);
  add(SITE.colonyShip, "Far Hope", 43, 2);
  add(SITE.colonyShip, "Long Light", 1, 0);
}
