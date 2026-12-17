import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { Camera } from "../src/map/camera";
import { Heights, TOP, scatter } from "../src/map/deep/heights";
import { buildShape, shapeName, templeName } from "../src/map/deep/kit";
import { FAITH_GENES, GENES, adapt, codeOf, faithCode, faithStyle, folkStyle, grand, humble, styleOf, type Gene, type Style } from "../src/map/deep/styles";
import { CULTURES, TRADITIONS } from "../src/map/deep/traditions";
import { carve } from "../src/map/deep/mesh";
import { MODELS } from "../src/map/deep/models";
import { PAIRS, SHADE } from "../src/map/deep/palette-pairs";
import { plantSquare } from "../src/map/deep/plants";
import { SMOKE, THING, lots, planTown, type Builders } from "../src/map/deep/towns";
import { LOOKS } from "../src/features/sites-art";
import { EVENT_COLORS } from "../src/map/palette";

/** Some people and some faith, as the map would find them. */
function builders(id: number): Builders {
  const folk = adapt(folkStyle(42, id, new Map()), 2 + (id % 8), id % 3);
  const ruler = adapt(folkStyle(42, id + 500, new Map()), 2 + (id % 8), id % 3);
  const all = (style: Style) => [style, humble(style), grand(style)].map(codeOf);
  return { folk: all(folk), layout: folk.layout, ruler: all(ruler), faith: faithCode(faithStyle(42, id, new Map())), faithColor: 4, biome: 2 + (id % 8) };
}

/** An island with a mountain in the middle and a river going south. */
function island(width = 120, height = 80) {
  const biome = new Uint8Array(width * height);
  const elevation = new Uint8Array(width * height);
  const flags = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const away = Math.hypot(x - width / 2, y - height / 2) / 34;
      elevation[i] = away > 1 ? 60 : 100 + 155 * (1 - away);
      biome[i] = away > 1 ? 0 : away < 0.3 ? 9 : 4;
      if (x === width / 2 && y > 55 && away <= 1) flags[i] = 1;
    }
  }
  return { width, height, biome, elevation, flags };
}

function deepCamera() {
  const land = island(960, 540);
  const heights = new Heights({ ...land });
  const camera = new Camera(960, 540);
  camera.ground = heights;
  camera.resize(1920, 1080);
  return camera;
}

const settle = (camera: Camera) => {
  let rounds = 0;
  while (camera.glide(16)) if (++rounds > 500) throw new Error("never arrives");
};

test("the sea lies at 0 and land rises from the beach", () => {
  const cells = island();
  const heights = new Heights(cells);
  expect(heights.at(3, 3)).toBe(0);
  expect(heights.at(60, 40)).toBeGreaterThan(TOP * 0.4);
  expect(heights.at(60 - 32, 40)).toBeLessThan(1);
  expect(Math.max(...heights.corners)).toBeLessThan(24);
  expect(Math.min(...heights.corners)).toBe(0);
});

test("3D starts above 2x, goes to 64x, and ends flat again", () => {
  const camera = deepCamera();
  expect(camera.deep).toBe(false);
  for (let i = 0; i < 5; i++) expect(camera.step(1)).toBe(true);
  expect(camera.zoom).toBe(64);
  expect(camera.step(1)).toBe(false);
  expect(camera.deep).toBe(true);
  settle(camera);
  expect(camera.scale).toBe(64);
  for (let i = 0; i < 6; i++) camera.step(-1);
  expect(camera.zoom).toBe(1);
  expect(camera.deep).toBe(true);
  settle(camera);
  expect(camera.deep).toBe(false);
  expect(camera.scale).toBe(1);
});

test("a spot on the land and its place on screen agree in 3D", () => {
  const camera = deepCamera();
  for (let i = 0; i < 3; i++) camera.step(1);
  camera.lookAt({ x: 480, y: 270 });
  settle(camera);
  camera.lookAt({ x: 480, y: 270 });
  for (const at of [{ x: 480, y: 270 }, { x: 455, y: 282 }, { x: 510, y: 260 }]) {
    const back = camera.toMap(camera.toScreen(at));
    expect(Math.hypot(back.x - at.x, back.y - at.y)).toBeLessThan(0.6);
  }
});

test("the land under the pointer stays there while the view glides in", () => {
  const camera = deepCamera();
  camera.step(1);
  settle(camera);
  camera.lookAt({ x: 480, y: 270 });
  const anchor = { x: 1200, y: 700 };
  const before = camera.toMap(anchor);
  camera.step(1, anchor);
  settle(camera);
  const after = camera.toMap(anchor);
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1);
});

test("at 2x the 3D view lines up with the flat map", () => {
  const camera = deepCamera();
  const flat = camera.toScreen({ x: 300, y: 200 });
  camera.step(1);
  // The glide has not moved yet, so the view is 3D but still looks straight down.
  expect(camera.deep).toBe(true);
  const deep = camera.toScreen({ x: 300, y: 200 });
  expect(Math.hypot(flat.x - deep.x, flat.y - deep.y)).toBeLessThan(1.5);
});

test("towns use known models and colors, stay on dry land and never change", () => {
  for (let size = 0; size <= 7; size++) {
    for (let group = 0; group <= 4; group++) {
      const look = { id: size * 10 + group, x: 50, y: 50, size, age: [3, 4, 5, 6, 7][group]!, group, color: 3, capital: true, ...builders(size * 10 + group) };
      const dry = (x: number) => x < 53;
      for (const far of [false, true]) {
        const plan = planTown(look, dry, far);
        expect([...planTown(look, dry, far).things]).toEqual([...plan.things]);
        for (const [model, list] of plan.things) {
          expect(MODELS[model]?.() ?? buildShape(model), model).toBeTruthy();
          expect(list.length % THING).toBe(0);
          for (let i = 0; i < list.length; i += THING) {
            expect(list[i + 6]).toBeLessThan(PAIRS.length);
            if (!["dirt", "road", "pier", "boat", "steamship", "banner", "turbine"].includes(model)) expect(list[i]).toBeLessThan(53);
          }
        }
      }
    }
  }
});

test("every model and every site sprite makes a solid with whole faces", () => {
  for (const [name, build] of Object.entries(MODELS)) {
    const mesh = build();
    expect(mesh.corners, name).toBeGreaterThan(0);
    expect(mesh.corners % 3, name).toBe(0);
    expect(mesh.spots.every(Number.isFinite), name).toBe(true);
  }
  for (const [name, grid] of Object.entries(LOOKS)) {
    expect(carve(grid, 0.4).corners, name).toBeGreaterThan(0);
    expect(carve(grid, 0.4, 3).corners, name).toBeGreaterThan(0);
  }
});

test("no slope is so steep that it turns into a wall", () => {
  const cells = island();
  // A tower of a mountain in the middle of a plain.
  cells.elevation[40 * 120 + 70] = cells.elevation[40 * 120 + 71] = 255;
  cells.biome[40 * 120 + 70] = cells.biome[40 * 120 + 71] = 9;
  const heights = new Heights(cells);
  let steepest = 0;
  for (let y = 1; y < 79; y++) for (let x = 1; x < 119; x++) steepest = Math.max(steepest, Math.abs(heights.at(x, y) - heights.at(x + 1, y)), Math.abs(heights.at(x, y) - heights.at(x, y + 1)));
  expect(steepest).toBeLessThan(1.5);
});

test("woods grow on land only and not in rivers", () => {
  const cells = island();
  for (const list of plantSquare(cells, 48, 48, 48).values()) {
    for (let i = 0; i < list.length; i += THING) {
      const at = Math.floor(list[i + 1]!) * cells.width + Math.floor(list[i]!);
      expect(cells.biome[at]).toBeGreaterThanOrEqual(2);
      expect(cells.flags[at]! & 1).toBe(0);
    }
  }
});

test("event colors sit where the markers look for them", () => {
  expect(PAIRS.length).toBe(SHADE.event + EVENT_COLORS.length);
  expect(SMOKE).toBeGreaterThan(PAIRS.length);
});

test("there are more than 10,000 kinds of house, and each one looks different", () => {
  const seen = new Set<string>();
  // Single peoples, drawn at random as the game does it.
  for (let folk = 1; folk <= 14_000; folk++) {
    const biome = 2 + (folk % 8);
    const mesh = buildShape(shapeName("h0", codeOf(adapt(folkStyle(7, folk, new Map()), biome, folk % 3)), biome, 1))!;
    if (folk % 500 === 0) expect(mesh.spots.every(Number.isFinite)).toBe(true);
    expect(mesh.corners).toBeLessThan(1200);
    const sides = mesh.spots.map((value) => Math.round(value * 50));
    seen.add(createHash("sha1").update(String(sides)).update(String(mesh.colors)).digest("hex"));
  }
  expect(seen.size).toBeGreaterThan(10_000);
});

test("every choice of every style builds a solid", () => {
  const plain = Object.fromEntries(Object.keys(GENES).map((gene) => [gene, 0])) as Record<Gene, number>;
  const shapes = ["camp", "h0", "h1", "h2", "hall", "keep", "wall", "wallTower", "gate", "flats", "tall", "office", "tower", "pod"] as const;
  for (const [gene, count] of Object.entries(GENES)) {
    for (let choice = 0; choice < count; choice++) {
      const code = codeOf({ ...plain, [gene]: choice });
      expect(styleOf(code)).toEqual({ ...plain, [gene]: choice });
      for (const shape of shapes) {
        for (const era of [0, 1, 2]) {
          const mesh = buildShape(shapeName(shape, code, 2 + (choice % 8), era))!;
          expect(mesh.corners, `${shape} ${gene} ${choice}`).toBeGreaterThan(0);
          expect(mesh.corners % 3).toBe(0);
          expect(mesh.spots.every(Number.isFinite), `${shape} ${gene} ${choice}`).toBe(true);
        }
      }
    }
  }
  for (let form = 0; form < FAITH_GENES.form; form++) {
    for (const size of [0, 1]) {
      for (let crown = 0; crown < FAITH_GENES.crown; crown++) {
        const mesh = buildShape(templeName(faithCode({ form, size, crown, wall: crown, cover: crown % 4 })))!;
        expect(mesh.corners).toBeGreaterThan(0);
        expect(mesh.spots.every(Number.isFinite), `temple ${form} ${size} ${crown}`).toBe(true);
      }
    }
  }
});

test("daughter peoples build much like their mothers", () => {
  const kin = new Map([[1, { id: 1, parent: 0 }], [2, { id: 2, parent: 1 }], [3, { id: 3, parent: 0 }]]);
  const same = (a: number, b: number) => {
    const [one, two] = [folkStyle(42, a, kin), folkStyle(42, b, kin)];
    return (Object.keys(GENES) as Gene[]).filter((gene) => one[gene] === two[gene]).length;
  };
  expect(same(1, 2)).toBeGreaterThanOrEqual(9);
  expect(same(1, 2)).toBeGreaterThan(same(1, 3));
});

test("every culture builds in its own tradition, and so do its daughters", () => {
  const seen = new Set<string>();
  for (let culture = 0; culture < CULTURES; culture++) {
    const kin = new Map(Array.from({ length: 40 }, (_, i) => [i + 1, { id: i + 1, parent: i, culture }]));
    const ways = TRADITIONS[culture]!;
    for (let id = 1; id <= 40; id++) {
      const [style, faith] = [folkStyle(42, id, kin), faithStyle(42, id, kin)];
      for (const [gene, list] of Object.entries(ways.style)) expect(list, `${ways.name} ${gene}`).toContain(style[gene as Gene]);
      for (const [gene, list] of Object.entries(ways.faith)) expect(list, `${ways.name} ${gene}`).toContain(faith[gene as keyof typeof FAITH_GENES]);
      seen.add(codeOf(style));
    }
    for (const [gene, list] of Object.entries(ways.style)) expect(Math.max(...list), gene).toBeLessThan(GENES[gene as Gene]);
    for (const [gene, list] of Object.entries(ways.faith)) expect(Math.max(...list), gene).toBeLessThan(FAITH_GENES[gene as keyof typeof FAITH_GENES]);
  }
  expect(seen.size).toBeGreaterThan(CULTURES * 25);
  // Those who move over to another culture take up its ways.
  const moved = new Map([[1, { id: 1, parent: 0, culture: 6 }], [2, { id: 2, parent: 1, culture: 10 }]]);
  expect(TRADITIONS[10]!.style.roof).toContain(folkStyle(42, 2, moved).roof);
});

test("level roofs do not stand in the snow, and deserts have no steep ones", () => {
  for (let folk = 1; folk < 200; folk++) {
    const style = folkStyle(3, folk, new Map());
    expect([11, 12, 13, 19, 20, 21]).not.toContain(adapt(style, 8).roof);
    expect([0, 1, 2, 5, 6, 7, 22]).not.toContain(adapt(style, 6).roof);
  }
});

test("towns of every layout keep their houses inside", () => {
  for (let layout = 0; layout < GENES.layout; layout++) {
    let draws = 0;
    const found = lots(layout, 40, 5, () => scatter(layout, draws++));
    expect(found.length).toBeGreaterThan(30);
    for (const [x, y] of found) expect(Math.hypot(x, y)).toBeLessThan(6.5);
  }
});
