import { across, within, wrap } from "../round";
import { scatter } from "./heights";
import { SKY, put, type Things, type TownLook, type TownPlan } from "./towns";

const [GRASS, STEPPE, FOREST, , DESERT, TUNDRA, SNOW, MOUNTAIN] = [2, 3, 4, 5, 6, 7, 8, 9] as const;

interface Place {
  cells: { width: number; height: number; biome: Uint8Array };
  dry: (x: number, y: number) => boolean;
  bounds: { left: number; top: number; right: number; bottom: number };
  /** Pixels per cell. */
  scale: number;
  /** Seconds. */
  time: number;
}

const FOLK = [3, 5, 8, 10, 11, 16, 16, 18] as const;
/** What grazes near a village, by land. */
const TAME: Readonly<Record<number, readonly string[]>> = {
  [GRASS]: ["sheep", "cow", "horse"], [STEPPE]: ["sheep", "horse", "cow"], [FOREST]: ["cow", "goat"], [DESERT]: ["goat", "goat"],
  [TUNDRA]: ["deer", "sheep"], [SNOW]: ["deer"], [MOUNTAIN]: ["goat", "sheep"],
};
/** What roams the open land. */
const WILD: Readonly<Record<number, readonly string[]>> = {
  [GRASS]: ["deer", "horse", "ox"], [STEPPE]: ["horse", "ox", "deer"], [DESERT]: ["goat"], [TUNDRA]: ["deer", "ox"], [SNOW]: ["deer"], [FOREST]: ["deer"],
};

/** A walk there and back: the place from 0 to 1, and whether it goes out or comes home. */
export function stroll(time: number, long: number, speed: number, phase: number): [at: number, out: boolean] {
  const part = ((time * speed) / Math.max(0.1, long) + phase * 2) % 2;
  return part < 1 ? [part, true] : [2 - part, false];
}

/** People on the roads and in the fields, animals, birds and whales. All of it is for looks only,
 * so it is made up from the place and the time and never asks the history. */
export function addLife(things: Things, towns: Iterable<{ look: TownLook; near: TownPlan | null }>, place: Place): void {
  const { cells, dry, bounds, scale, time } = place;
  const homes: [number, number, number][] = [];
  for (const { look, near } of towns) {
    homes.push([look.x, look.y, near?.radius ?? 5]);
    if (!near || scale < 10) continue;
    const { id, size, group, color } = look;
    const dress = dressColor(look.folk[0] ?? "", color, group);
    const roll = (n: number) => scatter(id * 53 + 11, n);
    if (scale >= 14) {
      for (let n = 0; n < FOLK[size]!; n++) {
        const kind = roll(n * 5);
        const phase = roll(n * 5 + 1);
        let [x, y, turn] = [look.x, look.y, 0];
        if (near.roads.length > 0 && (kind < 0.62 || near.fields.length === 0)) {
          const [way, long] = near.roads[n % near.roads.length]!;
          const driving = size >= 5 && group >= 2 && kind < 0.3;
          const [at, out] = stroll(time, long, driving ? 1.6 : 0.3 + 0.2 * phase, phase);
          const side = (out ? 1 : -1) * (driving ? 0.12 : 0.06 + 0.1 * phase);
          const away = 0.5 + at * (long - 0.4);
          x += Math.cos(way) * away - Math.sin(way) * side;
          y += Math.sin(way) * away + Math.cos(way) * side;
          turn = out ? way : way + Math.PI;
          if (driving) {
            if (dry(x, y)) put(things, "car", { x, y, turn, size: 0.42, tall: 0.5, color, seed: phase });
            continue;
          }
        } else if (near.fields.length > 0 && kind < 0.9) {
          // Farmers walk up and down their field.
          const [fx, fy] = near.fields[n % near.fields.length]!;
          const [at, out] = stroll(time, 1.2, 0.16, phase);
          x = fx + at * 1.2 - 0.6;
          y = fy + (roll(n * 5 + 2) - 0.5) * 0.7;
          turn = out ? 0 : Math.PI;
        } else {
          const angle = phase * 6.28 + time * 0.12 * (phase > 0.5 ? 1 : -1);
          x += Math.cos(angle) * 1.3;
          y += Math.sin(angle) * 1.2;
          turn = angle + (phase > 0.5 ? Math.PI / 2 : -Math.PI / 2);
        }
        if (dry(x, y)) put(things, "person", { x, y, turn, lift: time ? Math.abs(Math.sin(time * 5 + phase * 20)) * 0.03 : 0, size: 0.95, color: dress, seed: phase });
      }
    }
    const tame = TAME[look.biome];
    if (tame && size >= 1 && size <= 5 && group < 3) {
      const angle = roll(901) * 6.28;
      const beast = tame[Math.floor(roll(902) * tame.length)]!;
      const [px, py] = [look.x + Math.cos(angle) * (near.radius + 2.9), look.y + Math.sin(angle) * (near.radius + 2.9)];
      for (let n = 0; n < 3 + size; n++) graze(things, beast, px, py, 1.1, id * 8 + n, time, dry);
    }
  }

  const each = (side: number, reach: number, visit: (square: number, x: number, y: number) => void) => {
    const columns = Math.round(cells.width / side);
    for (let j = Math.max(0, Math.floor((bounds.top - reach) / side)); j * side < Math.min(cells.height, bounds.bottom + reach); j++) {
      for (let i = 0; i < columns; i++) {
        if (!within((i + 0.5) * side, bounds.left - reach - side / 2, bounds.right + reach + side / 2, cells.width)) continue;
        const square = j * columns + i;
        visit(square, (i + 0.2 + 0.6 * scatter(square, 71)) * side, (j + 0.2 + 0.6 * scatter(square, 72)) * side);
      }
    }
  };
  const landAt = (x: number, y: number) => cells.biome[Math.min(cells.height - 1, Math.floor(y)) * cells.width + Math.floor(wrap(x, cells.width))]!;

  if (scale >= 8) {
    each(26, 8, (square, x, y) => {
      const wild = WILD[landAt(x, y)];
      if (!wild || scatter(square, 73) > 0.6 || homes.some(([hx, hy, r]) => Math.hypot(across(hx, x, cells.width), hy - y) < r + 6)) return;
      const beast = wild[Math.floor(scatter(square, 74) * wild.length)]!;
      const drift = time * 0.02 + scatter(square, 75) * 6.28;
      const [cx, cy] = [x + Math.cos(drift) * 3.5, y + Math.sin(drift) * 3];
      const many = 4 + Math.floor(scatter(square, 76) * 6);
      for (let n = 0; n < many; n++) graze(things, beast, cx, cy, 1.7, square * 16 + n, time, dry);
    });
  }
  if (scale >= 6) {
    each(58, 24, (square, x, y) => {
      if (scatter(square, 77) > 0.55 || landAt(x, y) < 1) return;
      const way = scatter(square, 78) > 0.5 ? 1 : -1;
      const round = time * 0.16 * way + scatter(square, 79) * 6.28;
      const [fx, fy, turn] = [x + Math.cos(round) * 13, y + Math.sin(round) * 9, round + (way * Math.PI) / 2];
      for (let n = 0; n < 7; n++) {
        const row = Math.ceil(n / 2) * 0.9;
        const side = (n % 2 ? 1 : -1) * row * 0.7;
        const flap = Math.sin(time * 9 + n * 1.7) > 0;
        put(things, flap ? "birdUp" : "birdDown", {
          x: fx - Math.cos(turn) * row - Math.sin(turn) * side, y: fy - Math.sin(turn) * row + Math.cos(turn) * side,
          lift: 12 + Math.sin(time * 0.6 + n) * 0.15, turn, size: 1.05, color: SKY, seed: 2,
        });
      }
    });
    each(74, 6, (square, x, y) => {
      if (landAt(x, y) !== 0 || scatter(square, 84) > 0.5) return;
      const part = (time / 26 + scatter(square, 85)) % 1;
      if (part > 0.45) return;
      const turn = scatter(square, 86) * 6.28;
      const [wx, wy] = [x + Math.cos(turn) * part * 14, y + Math.sin(turn) * part * 14];
      if (landAt(wx, wy) !== 0) return;
      const up = Math.sin((part / 0.45) * Math.PI);
      put(things, "whale", { x: wx, y: wy, turn, lift: -0.5 + up * 0.45, size: 1.1 });
      if (part > 0.18 && part < 0.28) put(things, "spout", { x: wx + Math.cos(turn) * 0.6, y: wy + Math.sin(turn) * 0.6, lift: 0.2, size: 1 + (part - 0.18) * 6 });
    });
  }
}

/** One animal that wanders a little around its herd. */
function graze(things: Things, beast: string, x: number, y: number, reach: number, seed: number, time: number, dry: (x: number, y: number) => boolean): void {
  const pace = 0.05 + 0.05 * scatter(seed, 91);
  const angle = scatter(seed, 92) * 6.28;
  const away = reach * Math.sqrt(scatter(seed, 93));
  const [a, b] = [time * pace + angle, time * pace * 0.7 + angle * 2];
  const [ax, ay] = [x + Math.cos(angle) * away + Math.cos(a) * 0.5, y + Math.sin(angle) * away + Math.sin(b) * 0.5];
  if (dry(ax, ay)) put(things, beast, { x: ax, y: ay, turn: Math.atan2(Math.cos(b) * 0.7, -Math.sin(a)), size: 0.9 + 0.25 * scatter(seed, 94), seed: scatter(seed, 95) });
}

/** Civ color slots people's clothes may take. */
const DRESS_SLOTS = 12;

/**
 * 0438: until the industrial ages people wear their culture's colors, the same for one people everywhere;
 * from then on they wear the realm's. `folk` is the people's building style code from styles.ts.
 */
export function dressColor(folk: string, realm: number, group: number): number {
  if (group > 0 || folk === "") return realm;
  let h = 0x811c9dc5;
  for (let i = 0; i < folk.length; i++) h = Math.imul(h ^ folk.charCodeAt(i), 0x01000193);
  return (h >>> 0) % DRESS_SLOTS;
}
