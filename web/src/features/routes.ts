import { Container, Sprite, Texture } from "pixi.js";
import { ROUTE, type Route } from "../contract";
import type { Feature, View, World } from "../feature";
import { CANVAS, CIV_COLORS, rgb } from "../map/palette";
import type { Prop } from "../map/deep/land";
import { within, wrap } from "../map/round";
import { pixelTexture } from "../map/view";
import { paintSprite } from "../sprites/paint";
import { formatYear } from "../year";
import "./routes.css";
import {
  decayingRoutes,
  KIND_NAMES,
  lineKey,
  nearest,
  openRoutes,
  paintLines,
  trace,
  travel,
  vehicleCount,
  type Cell,
} from "./routes-paths";
import { LOOKS, facing, vehicleLooks } from "./routes-sprites";

const UPDATES_PER_SECOND = 15;
const MOST_VEHICLES = 150;
/** Cells between two cars of a train. */
const CAR_GAP = 4;

interface Vehicle {
  route: Route;
  index: number;
  count: number;
  looks: string[];
  color: string;
  dark: string;
  sprites: Sprite[];
  shown: string[];
  air: boolean;
}

/** Caravans, ships, trains, trucks and planes along the trade routes. */
export function setUp(world: World): Feature {
  const { store, map, info } = world;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const lines = new Sprite({ texture: Texture.EMPTY });
  const ground = new Container();
  const air = new Container();
  // 0285: the road network as a map mode: the land goes dark so the routes stand out.
  const dark = new Sprite(pixelTexture(Uint8Array.from([...rgb(CANVAS), 255]), 1, 1));
  dark.width = info.width;
  dark.height = info.height;
  dark.alpha = 0.6;
  dark.visible = false;
  map.layer("ground").addChild(dark, lines, ground);
  world.addMode("roads", "Roads");
  map.layer("air").addChild(air);

  if (new URLSearchParams(location.search).get("routes") === "demo") makeDemo(world);

  const paths = new Map<number, Cell[]>();
  const textures = new Map<string, Texture>();
  let view: View | null = null;
  let open: Route[] = [];
  let lineSignature = "";
  let vehicleSignature = "";
  let vehicles: Vehicle[] = [];
  let clock = 0;
  let lastWork = 0;
  let low = false;
  let running = false;

  const age = (route: Route): number => {
    if (new URLSearchParams(location.search).get("routes") === "demo") return route.id % 8;
    const civ = store.civs.get(store.settlements.get(route.from)?.civ ?? -1);
    return view?.moment.civs.get(civ?.id ?? -1)?.age ?? civ?.age ?? 0;
  };

  const pathOf = (route: Route): Cell[] => {
    let path = paths.get(route.id);
    if (!path) paths.set(route.id, (path = trace(route.points, info.width)));
    return path;
  };

  const owner = (route: Route): [string, string] => {
    const civ = store.civs.get(store.settlements.get(route.from)?.civ ?? -1);
    return [...(CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0])] as [string, string];
  };

  const texture = (name: string, direction: number, color: string, dark: string): Texture => {
    const key = `${name}|${direction}|${color}`;
    let found = textures.get(key);
    if (!found) {
      const grid = facing(LOOKS[name]!, direction);
      found = pixelTexture(paintSprite(grid, color, dark), grid[0]!.length, grid.length);
      textures.set(key, found);
    }
    return found;
  };

  function repaint(): void {
    map.setWays(
      open.filter(({ kind }) => kind !== ROUTE.air).map((route) => ({ cells: pathOf(route), model: route.kind === ROUTE.sea ? "wake" : route.kind === ROUTE.rail ? "rail" : route.kind === ROUTE.highway ? "highway" : "road" })),
    );
    lines.texture.destroy(true);
    const river = (x: number, y: number): boolean => ((world.cells.flags[y * info.width + (((x % info.width) + info.width) % info.width)] ?? 0) & 1) !== 0;
    const fading = view ? decayingRoutes(store.routes.values(), view.year) : [];
    const paths = new Map([...open, ...fading.map((f) => f.route)].map((r) => [r.id, pathOf(r)]));
    lines.texture = pixelTexture(paintLines(open, paths, info.width, info.height, river, fading), info.width, info.height);
  }

  function rebuild(): void {
    for (const vehicle of vehicles) for (const sprite of vehicle.sprites) sprite.destroy();
    vehicles = [];
    const cap = low ? MOST_VEHICLES / 2 : MOST_VEHICLES;
    for (const route of [...open].sort((a, b) => b.traffic - a.traffic || a.id - b.id)) {
      const count = low ? 1 : vehicleCount(route.traffic);
      for (let index = 0; index < count && vehicles.length < cap; index++) {
        const looks = vehicleLooks(route.kind, age(route));
        const [color, dark] = owner(route);
        const isAir = route.kind === ROUTE.air;
        const sprites = looks.map(() => new Sprite({ roundPixels: true, visible: false }));
        (isAir ? air : ground).addChild(...sprites);
        vehicles.push({ route, index, count, looks, color, dark, sprites, shown: [], air: isAir });
      }
    }
    place(true);
  }

  /** Puts every vehicle where the clock says. `everything` ignores the window. */
  function place(everything = false): void {
    const { left, top, right, bottom } = map.camera.bounds;
    for (const vehicle of vehicles) {
      const path = pathOf(vehicle.route);
      const { at, forward } = travel(path.length - 1, vehicle.route.kind, clock, vehicle.route.id, vehicle.index, vehicle.count);
      const [x, y] = path[at] ?? path[0]!;
      const inside = everything || (within(x, left - 12, right + 12, info.width) && y > top - 12 && y < bottom + 12);
      vehicle.sprites[0]!.visible = inside;
      if (!inside) {
        for (const sprite of vehicle.sprites) sprite.visible = false;
        continue;
      }
      vehicle.sprites.forEach((sprite, car) => {
        const step = forward ? -1 : 1;
        const place = path[Math.min(path.length - 1, Math.max(0, at + step * car * CAR_GAP))] ?? path[0]!;
        const ahead = path[Math.min(path.length - 1, Math.max(0, at + step * car * CAR_GAP + (forward ? 3 : -3)))] ?? place;
        const behind = path[Math.min(path.length - 1, Math.max(0, at + step * car * CAR_GAP + (forward ? -3 : 3)))] ?? place;
        const [dx, dy] = [ahead[0] - behind[0], ahead[1] - behind[1]];
        const direction = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 2 : 3) : dx < 0 ? 1 : 0;
        const key = `${vehicle.looks[car]}|${direction}`;
        if (vehicle.shown[car] !== key) {
          sprite.texture = texture(vehicle.looks[car]!, direction, vehicle.color, vehicle.dark);
          vehicle.shown[car] = key;
        }
        sprite.visible = true;
        sprite.position.set(wrap(place[0], info.width) - (sprite.texture.width >> 1), place[1] - (sprite.texture.height >> 1));
      });
    }
  }

  /** The same vehicles as solids, between two cells where the clock says so. */
  function solids(): Prop[] {
    if (map.mode !== "political" && map.mode !== "terrain") return [];
    const props: Prop[] = [];
    for (const { route, index, count, looks, air } of vehicles) {
      const path = pathOf(route);
      if (path.length < 2) continue;
      const { exact, forward } = travel(path.length - 1, route.kind, clock, route.id, index, count);
      const color = store.civs.get(store.settlements.get(route.from)?.civ ?? -1)?.color ?? 0;
      const spot = (at: number): Cell => {
        const safe = Math.min(path.length - 1.001, Math.max(0, at));
        const [a, b] = [path[Math.floor(safe)]!, path[Math.floor(safe) + 1]!];
        const part = safe - Math.floor(safe);
        return [a[0] + (b[0] - a[0]) * part + 0.5, a[1] + (b[1] - a[1]) * part + 0.5];
      };
      const way = forward ? 1 : -1;
      looks.forEach((model, car) => {
        const at = exact - way * car * 1.15;
        const [x, y] = spot(at);
        const [ahead, behind] = [spot(at + way * 2), spot(at - way * 2)];
        // Planes climb and land at the ends of their route.
        const lift = air ? 0.3 + 6 * Math.min(1, Math.min(exact, path.length - 1 - exact) / 14) : 0;
        props.push({ model, x, y, lift, turn: Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]), color, seed: (route.id * 0.37 + index * 0.21 + car * 0.11) % 1 });
      });
    }
    return props;
  }
  map.addProps([lines, ground, air], solids);

  function sync(now: View): void {
    view = now;
    const zoomedOut = map.camera.zoom === 1;
    open = openRoutes(store.routes.values(), now.year);
    // Fading roads are painted again each decade, as they thin out.
    const key = `${lineKey(open)}|${Math.floor(now.year / 10)}`;
    if (key !== lineSignature) {
      lineSignature = key;
      repaint();
    }
    const signature = `${lineKey(open)}|${open.map((r) => `${r.traffic}.${age(r)}.${owner(r)[0]}`).join(",")}|${zoomedOut}`;
    if (signature !== vehicleSignature) {
      vehicleSignature = signature;
      low = zoomedOut;
      rebuild();
    }
  }

  const moving = (): boolean => world.speed() > 0 && (map.mode === "political" || map.mode === "terrain") && !still.matches;

  function step(now: number): boolean {
    if (!moving()) {
      running = false;
      return false;
    }
    if (now - lastWork < 1000 / UPDATES_PER_SECOND) return true;
    const began = performance.now();
    clock += Math.min(now - (lastWork || now), 250) / 1000;
    lastWork = now;
    place();
    document.documentElement.dataset.routeMs = (performance.now() - began).toFixed(2);
    return true;
  }

  function start(): void {
    if (running || !moving()) return;
    running = true;
    lastWork = 0;
    map.animate(step);
  }

  // ---- Hover ----
  const tip = document.createElement("div");
  tip.id = "route-tip";
  tip.className = "panel caption";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.append(tip);
  let timer = 0;

  const hide = (): void => {
    clearTimeout(timer);
    tip.hidden = true;
  };
  const canvas = document.getElementById("map") ?? document.body;
  canvas.addEventListener("pointermove", (event) => {
    hide();
    const [clientX, clientY] = [event.clientX, event.clientY];
    timer = window.setTimeout(() => {
      if (document.getElementById("tooltip")?.hidden === false) return;
      const spot = map.toMap({ x: clientX * map.scale, y: clientY * map.scale });
      const id = nearest(new Map(open.map((r) => [r.id, pathOf(r)])), spot.x, spot.y, Math.max(1.5, 6 / map.camera.zoom), info.width);
      const route = id === null ? undefined : store.routes.get(id);
      if (!route) return;
      const name = (settlement: number): string => store.settlements.get(settlement)?.name ?? "somewhere";
      tip.textContent = `${KIND_NAMES[route.kind] ?? "Route"} from ${name(route.from)} to ${name(route.to)}, opened ${formatYear(route.openedYear)}`;
      tip.hidden = false;
      const x = clientX + 18 + tip.offsetWidth > window.innerWidth ? clientX - 18 - tip.offsetWidth : clientX + 18;
      tip.style.translate = `${Math.max(8, x)}px ${Math.min(clientY + 12, window.innerHeight - tip.offsetHeight - 8)}px`;
    }, 500);
  });
  canvas.addEventListener("pointerleave", hide);
  canvas.addEventListener("pointerdown", hide);

  map.onMode((mode) => {
    dark.visible = mode === "roads";
    start();
  });

  return {
    frame(_changes, now) {
      sync(now);
      start();
    },
    draw(now) {
      sync(now);
      if (!running) place();
    },
  };
}

/** A made-up network for looking at the sprites: add ?routes=demo to the address. */
function makeDemo(world: World): void {
  const towns = [...world.store.standing.values()].slice(0, 6);
  const [first] = towns;
  if (!first) return;
  const base = world.info.startYear;
  const lines: [number, number[]][] = [
    [0, [350, 190, 400, 190, 400, 215, 460, 215]],
    [1, [350, 240, 420, 240, 450, 260]],
    [2, [350, 290, 410, 290, 410, 320, 480, 320]],
    [3, [350, 350, 400, 360, 470, 360]],
    [4, [500, 190, 620, 260]],
    [2, [520, 300, 520, 350, 590, 350]],
    [1, [520, 230, 560, 230, 560, 270, 600, 290]],
  ];
  lines.forEach(([kind, points], i) => {
    const id = 9000 + i;
    world.store.routes.set(id, { id, kind, from: first.id, to: towns[(i + 1) % towns.length]!.id, points, traffic: 1 + ((i * 2) % 5), openedYear: base, closedYear: null });
  });
}
