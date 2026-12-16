import { COAST_FOAM, rgb } from "../palette";
import { INK, Mesh, PAINT, type Ink } from "./mesh";

/** Walls go this far into the ground, so nothing floats on a slope. */
const DEEP = -0.6;

function windows(mesh: Mesh, ink: Ink, wide: number, deep: number, floors: readonly number[], across: number, size = 0.14, tall = 0.16): Mesh {
  for (const z of floors) {
    for (let i = 0; i < across; i++) {
      const x = ((i + 0.5) / across - 0.5) * wide;
      for (const side of [1, -1]) {
        const y = (side * (deep + 0.02)) / 2;
        const corners = [[x - (side * size) / 2, y, z], [x - (side * size) / 2, y, z + tall], [x + (side * size) / 2, y, z + tall], [x + (side * size) / 2, y, z]] as const;
        mesh.face(ink, ...corners);
      }
    }
  }
  return mesh;
}

function house(wall: Ink, roof: Ink, wide: number, deep: number, tall: number, ridge: number): Mesh {
  const mesh = new Mesh().block(wall, wide, deep, [DEEP, tall]).gable(roof, wall, wide, deep, [tall, tall + ridge]);
  mesh.block(INK.ink, 0.16, 0.03, [0, 0.26], [0, deep / 2]);
  return windows(mesh, INK.shutter, wide, deep, [tall - 0.2], 2, 0.1, 0.1);
}

function battlements(mesh: Mesh, ink: Ink, wide: number, deep: number, z: number): Mesh {
  const tooth = 0.16;
  for (const x of [-1, 0, 1]) for (const y of [-1, 1]) mesh.block(ink, tooth, tooth, [z, z + 0.14], [(x * (wide - tooth)) / 2, (y * (deep - tooth)) / 2]);
  for (const x of [-1, 1]) mesh.block(ink, tooth, tooth, [z, z + 0.14], [(x * (wide - tooth)) / 2, 0]);
  return mesh;
}

function banner(mesh: Mesh, z: number, size = 1): Mesh {
  mesh.block(INK.ink, 0.07 * size, 0.07 * size, [z, z + 1.1 * size]);
  return mesh.box(INK.main, [0.03 * size, 0.7 * size], [-0.03 * size, 0.03 * size], [z + 0.65 * size, z + 1.05 * size]);
}

function skyscraper(steps: readonly (readonly [number, number, number])[], wall: Ink, spire = 0): Mesh {
  const mesh = new Mesh();
  let z = 0;
  steps.forEach(([wide, deep, tall], i) => {
    mesh.block(wall, wide, deep, [i === 0 ? DEEP : z, z + tall], [0, 0], INK.darkStone);
    const floors = Array.from({ length: Math.floor(tall / 0.32) }, (_, floor) => z + 0.1 + floor * 0.32);
    windows(mesh, INK.window, wide, deep, floors, Math.max(2, Math.round(wide / 0.24)), 0.16, 0.18);
    for (const floor of floors) {
      for (const side of [1, -1]) {
        const x = (side * (wide + 0.02)) / 2;
        const half = deep * 0.4;
        mesh.face(INK.window, [x, side * half, floor], [x, side * half, floor + 0.18], [x, -side * half, floor + 0.18], [x, -side * half, floor]);
      }
    }
    z += tall;
  });
  mesh.block(INK.main, steps.at(-1)![0] + 0.04, steps.at(-1)![1] + 0.04, [z - 0.08, z + 0.02]);
  if (spire) mesh.drum(INK.steel, 4, [0.08, 0], [z, z + spire]);
  return mesh;
}

/** A hull pointing east with its waterline at 0. */
function hull(ink: Ink, long: number, wide: number, tall: number, deck: Ink = INK.thatch): Mesh {
  const [bow, side, stern] = [long / 2, wide / 2, -long / 2];
  const mesh = new Mesh();
  const top = [[bow, 0, tall + 0.08], [long * 0.22, side, tall], [stern, side * 0.8, tall + 0.05], [stern, -side * 0.8, tall + 0.05], [long * 0.22, -side, tall]] as const;
  const low = top.map(([x, y]) => [x * 0.86, y * 0.6, -0.12] as const);
  top.forEach((a, i) => {
    const n = (i + 1) % top.length;
    mesh.face(ink, low[i]!, low[n]!, top[n]!, a);
  });
  // Seen from above, the corners run clockwise.
  return mesh.face(deck, ...[...top].reverse());
}

function sail(mesh: Mesh, x: number, wide: number, z: readonly [number, number], ink: Ink = INK.paper): Mesh {
  mesh.block(INK.ink, 0.05, 0.05, [0, z[1] + 0.12], [x, 0]);
  mesh.box(ink, [x + 0.03, x + 0.09], [-wide / 2, wide / 2], z);
  return mesh;
}

/** A flat patch that follows the ground. Stripes run along x. */
function patch(stripes: readonly Ink[], cuts: number): Mesh {
  const mesh = new Mesh();
  stripes.forEach((ink, row) => {
    const [y0, y1] = [row / stripes.length - 0.5, (row + 1) / stripes.length - 0.5];
    for (let i = 0; i < cuts; i++) {
      const [x0, x1] = [i / cuts - 0.5, (i + 1) / cuts - 0.5];
      mesh.face(ink, [x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]);
    }
  });
  return mesh;
}

function plaza(ink: Ink): Mesh {
  const mesh = new Mesh();
  const at = (i: number, r: number) => {
    const reach = r * (0.88 + 0.12 * Math.sin(i * 2.4));
    return [Math.cos((i / 14) * 2 * Math.PI) * reach, Math.sin((i / 14) * 2 * Math.PI) * reach, 0] as const;
  };
  for (let i = 0; i < 14; i++) {
    const n = (i + 1) % 14;
    mesh.face(ink, [0, 0, 0], at(i, 0.34), at(n, 0.34));
    for (const [near, far] of [[0.34, 0.67], [0.67, 1]] as const) mesh.face(ink, at(i, near), at(i, far), at(n, far), at(n, near));
  }
  return mesh;
}

/** Wings, body and tail, pointing east. */
function aircraft(body: Ink, wing: Ink, long: number, span: number, swept: number): Mesh {
  const mesh = new Mesh().block(body, long, 0.22, [0, 0.22]);
  mesh.drum(INK.glass, 4, [0.12, 0.12], [0.1, 0.28], [long * 0.36, 0]);
  for (const side of [1, -1]) {
    const tip = (side * span) / 2;
    mesh.face(wing, [0.28, 0, 0.14], [-0.2, 0, 0.14], [-0.2 - swept, tip, 0.14], [0.02 - swept, tip, 0.14]);
    mesh.face(wing, [0.02 - swept, tip, 0.13], [-0.2 - swept, tip, 0.13], [-0.2, 0, 0.13], [0.28, 0, 0.13]);
  }
  mesh.block(wing, 0.2, 0.7, [0.16, 0.2], [-long * 0.45, 0]);
  return mesh.block(wing, 0.2, 0.05, [0.2, 0.5], [-long * 0.45, 0]);
}

const tree = (trunk: number, build: (mesh: Mesh) => Mesh): Mesh => build(new Mesh().drum(INK.darkStone, 3, [0.07, 0.06], [-0.3, trunk]));

/** Every shape that can stand on the map. */
export const MODELS: Readonly<Record<string, () => Mesh>> = {
  // ---- Plants and stones. `main` is the light leaf color and `dark` the dark one. ----
  fir: () => tree(0.2, (m) => m.drum(INK.dark, 5, [0.36, 0], [0.18, 0.85]).drum(INK.main, 5, [0.27, 0], [0.55, 1.2])),
  oak: () => tree(0.3, (m) => m.drum(INK.dark, 5, [0.22, 0.42], [0.25, 0.55]).drum(INK.main, 5, [0.42, 0.16], [0.55, 0.95])),
  palm: () => tree(0.75, (m) => m.drum(INK.main, 5, [0.5, 0], [0.62, 0.86]).drum(INK.dark, 4, [0.26, 0], [0.78, 0.98])),
  rock: () => new Mesh().drum(INK.dark, 5, [0.4, 0.2], [-0.3, 0.32], [0, 0], INK.main).drum(INK.main, 4, [0.2, 0], [-0.2, 0.26], [0.36, 0.14]),
  bush: () => new Mesh().drum(INK.main, 4, [0.2, 0.08], [-0.1, 0.2]),
  cactus: () => new Mesh().block(INK.main, 0.12, 0.12, [-0.2, 0.55]).block(INK.dark, 0.34, 0.1, [0.22, 0.32]).block(INK.main, 0.1, 0.1, [0.3, 0.46], [0.16, 0]),

  // ---- Old towns ----
  tent: () => new Mesh().drum(INK.main, 4, [0.52, 0.42], [DEEP, 0.14]).drum(INK.thatch, 4, [0.44, 0], [0.14, 0.85]).block(INK.ink, 0.16, 0.03, [0, 0.3], [0, 0.36]),
  hut: () => new Mesh().drum(INK.paper, 6, [0.36, 0.36], [DEEP, 0.32]).drum(INK.thatch, 6, [0.54, 0], [0.28, 0.86]).block(INK.ink, 0.16, 0.04, [0, 0.24], [0, 0.32]),
  longhouse: () => house(INK.paper, INK.thatch, 1.25, 0.6, 0.32, 0.42),
  house: () => house(INK.paper, INK.main, 0.82, 0.6, 0.42, 0.36),
  houseDark: () => house(INK.paper, INK.dark, 0.7, 0.62, 0.5, 0.4),
  tallHouse: () => windows(house(INK.paper, INK.main, 0.62, 0.6, 0.85, 0.42), INK.shutter, 0.62, 0.6, [0.3], 2, 0.1, 0.12),
  temple: () => {
    const mesh = new Mesh().block(INK.stone, 1.7, 1.15, [DEEP, 0.16]).block(INK.paper, 1.1, 0.6, [0.16, 0.7]);
    for (let i = 0; i < 5; i++) for (const y of [-0.42, 0.42]) mesh.block(INK.paper, 0.13, 0.13, [0.16, 0.75], [(i - 2) * 0.34, y]);
    return mesh.block(INK.stone, 1.6, 1.05, [0.75, 0.84]).gable(INK.main, INK.paper, 1.5, 0.95, [0.84, 1.2]);
  },
  church: () =>
    windows(new Mesh().block(INK.paper, 1.3, 0.6, [DEEP, 0.7]).gable(INK.dark, INK.paper, 1.3, 0.6, [0.7, 1.15]), INK.shutter, 1.2, 0.6, [0.26], 3, 0.1, 0.26)
      .block(INK.paper, 0.46, 0.46, [DEEP, 1.4], [-0.72, 0]).drum(INK.main, 4, [0.38, 0], [1.4, 2.3], [-0.72, 0]),
  keep: () => {
    const mesh = battlements(new Mesh().block(INK.stone, 1.5, 1.3, [DEEP, 1.5]), INK.stone, 1.5, 1.3, 1.5);
    for (const x of [-0.78, 0.78]) {
      for (const y of [-0.66, 0.66]) mesh.drum(INK.stone, 6, [0.3, 0.27], [DEEP, 1.9], [x, y]).drum(INK.main, 6, [0.38, 0], [1.9, 2.6], [x, y]);
    }
    windows(mesh, INK.shutter, 1.2, 1.3, [0.5, 1], 3, 0.1, 0.22).block(INK.ink, 0.36, 0.04, [0, 0.5], [0, 0.65]);
    return banner(mesh, 1.5, 1.2);
  },
  wall: () => {
    const mesh = new Mesh().block(INK.stone, 1.1, 0.24, [DEEP * 2, 0.55], [0, 0], INK.darkStone);
    for (const x of [-0.4, 0, 0.4]) mesh.block(INK.stone, 0.18, 0.26, [0.55, 0.68], [x, 0]);
    return mesh;
  },
  wallTower: () => battlements(new Mesh().drum(INK.stone, 6, [0.34, 0.3], [DEEP * 2, 0.95]), INK.stone, 0.5, 0.5, 0.95),
  gate: () => {
    const mesh = new Mesh().block(INK.stone, 1.1, 0.4, [DEEP * 2, 0.8]).block(INK.ink, 0.4, 0.44, [0, 0.46]);
    for (const x of [-0.5, 0.5]) mesh.block(INK.stone, 0.34, 0.5, [DEEP * 2, 1.15], [x, 0]).drum(INK.main, 4, [0.32, 0], [1.15, 1.6], [x, 0]);
    return mesh;
  },
  windmill: () => {
    const mesh = new Mesh().drum(INK.paper, 6, [0.36, 0.24], [DEEP, 1]).drum(INK.main, 6, [0.32, 0], [1, 1.35]);
    for (const [dx, dz] of [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]] as const) {
      mesh.face(INK.thatch, [0, 0.36, 0.95], [dx * 1.1, 0.36, 0.95 + dz * 0.8], [dx * 0.8, 0.36, 0.95 + dz * 1.1]);
      mesh.face(INK.thatch, [dx * 0.8, 0.37, 0.95 + dz * 1.1], [dx * 1.1, 0.37, 0.95 + dz * 0.8], [0, 0.37, 0.95]);
    }
    return mesh;
  },
  domeHall: () => {
    const mesh = new Mesh().block(INK.paper, 1.9, 1.2, [DEEP, 0.75], [0, 0], INK.stone).drum(INK.paper, 8, [0.52, 0.52], [0.75, 1.15]);
    mesh.drum(INK.main, 8, [0.58, 0.4], [1.15, 1.45]).drum(INK.main, 8, [0.4, 0], [1.45, 1.65]).drum(INK.light, 4, [0.05, 0], [1.6, 2]);
    for (let i = 0; i < 4; i++) mesh.block(INK.stone, 0.1, 0.1, [0, 0.75], [(i - 1.5) * 0.3, 0.66]);
    return windows(mesh, INK.shutter, 1.9, 1.2, [0.3], 6, 0.1, 0.24);
  },

  // ---- Later towns ----
  brickHouse: () => house(INK.brick, INK.darkStone, 0.8, 0.6, 0.5, 0.32).block(INK.brick, 0.13, 0.13, [0.6, 1], [0.24, -0.12]),
  tenement: () =>
    windows(new Mesh().block(INK.brick, 1, 0.64, [DEEP, 1.15], [0, 0], INK.darkStone), INK.shutter, 1, 0.64, [0.15, 0.48, 0.81], 4, 0.12, 0.18)
      .block(INK.main, 1.04, 0.68, [1.1, 1.18], [0, 0], INK.darkStone).block(INK.brick, 0.14, 0.14, [1.15, 1.4], [0.3, 0]),
  factory: () => {
    const mesh = windows(new Mesh().block(INK.brick, 1.9, 1.1, [DEEP, 0.62], [0, 0], INK.darkStone), INK.shutter, 1.8, 1.1, [0.22], 6, 0.16, 0.2);
    for (const x of [-0.63, 0, 0.63]) {
      mesh.face(INK.steel, [x - 0.31, 0.55, 0.62], [x - 0.31, -0.55, 0.62], [x + 0.31, -0.55, 0.98], [x + 0.31, 0.55, 0.98]);
      mesh.face(INK.window, [x + 0.31, 0.55, 0.62], [x + 0.31, 0.55, 0.98], [x + 0.31, -0.55, 0.98], [x + 0.31, -0.55, 0.62]);
      mesh.face(INK.brick, [x - 0.31, 0.55, 0.62], [x + 0.31, 0.55, 0.98], [x + 0.31, 0.55, 0.62]);
    }
    for (const x of [-0.6, 0.5]) mesh.drum(INK.brick, 6, [0.15, 0.1], [0.3, 2.1], [x, -0.75]).drum(INK.main, 6, [0.13, 0.12], [1.8, 2], [x, -0.75]);
    return mesh;
  },
  tank: () => new Mesh().drum(INK.steel, 8, [0.45, 0.45], [DEEP, 0.75], [0, 0], INK.paper).drum(INK.main, 8, [0.47, 0.47], [0.5, 0.6]),
  block: () =>
    windows(new Mesh().block(INK.paper, 0.95, 0.6, [DEEP, 1.7], [0, 0], INK.stone), INK.window, 0.95, 0.6, [0.12, 0.44, 0.76, 1.08, 1.4], 4, 0.16, 0.17)
      .block(INK.main, 0.99, 0.64, [1.64, 1.74], [0, 0], INK.stone),
  office: () => skyscraper([[0.85, 0.75, 2.3]], INK.steel),
  stepTower: () => skyscraper([[1, 0.9, 1.5], [0.76, 0.68, 1.2], [0.5, 0.46, 0.8]], INK.stone, 0.9),
  glassTower: () => skyscraper([[0.8, 0.8, 3.1], [0.6, 0.6, 0.9]], INK.glass, 0.6),
  dome: () => new Mesh().drum(INK.steel, 8, [1, 1], [DEEP, 0.16]).drum(INK.window, 8, [0.96, 0.76], [0.16, 0.62]).drum(INK.glass, 8, [0.76, 0.4], [0.62, 0.92]).drum(INK.window, 8, [0.4, 0], [0.92, 1.02]),
  turbine: () => {
    const mesh = new Mesh().drum(INK.paper, 4, [0.09, 0.05], [DEEP, 2.1]).block(INK.main, 0.12, 0.3, [2.04, 2.18]);
    for (let i = 0; i < 3; i++) {
      const [a, b] = [Math.cos(i * 2.094 + 0.5), Math.sin(i * 2.094 + 0.5)];
      mesh.face(INK.paper, [b * 0.07, 0.17, 2.1 - a * 0.07], [a * 1.1, 0.17, 2.1 + b * 1.1], [-b * 0.07, 0.17, 2.1 + a * 0.07]);
      mesh.face(INK.paper, [-b * 0.07, 0.16, 2.1 + a * 0.07], [a * 1.1, 0.16, 2.1 + b * 1.1], [b * 0.07, 0.16, 2.1 - a * 0.07]);
    }
    return mesh;
  },
  banner: () => {
    const mesh = new Mesh().block(INK.ink, 0.09, 0.09, [DEEP, 2.6]).box(INK.main, [0.04, 0.95], [-0.03, 0.03], [1.95, 2.5]);
    return mesh.drum(INK.light, 4, [0.1, 0], [2.6, 2.78]);
  },
  pier: () => {
    const mesh = new Mesh().block(INK.thatch, 2.2, 0.36, [0.16, 0.24], [1.1, 0]);
    for (const x of [0.4, 1.2, 2]) for (const y of [-0.16, 0.16]) mesh.block(INK.darkStone, 0.09, 0.09, [-0.3, 0.3], [x, y]);
    return mesh;
  },

  // ---- Lying on the ground ----
  field: () => patch([INK.main, INK.dark, INK.main, INK.dark, INK.main, INK.dark], 3),
  road: () => patch([INK.main], 8),
  dirt: () => plaza(INK.main),
  rail: () => {
    const mesh = new Mesh();
    for (let i = 0; i < 4; i++) {
      const [x0, x1] = [i / 4 - 0.5, (i + 1) / 4 - 0.5];
      mesh.face(INK.dark, [x0, -0.5, 0], [x1, -0.5, 0], [x1, 0.5, 0], [x0, 0.5, 0]);
      mesh.face(INK.ink, [x0 + 0.07, -0.42, 0.01], [x0 + 0.17, -0.42, 0.01], [x0 + 0.17, 0.42, 0.01], [x0 + 0.07, 0.42, 0.01]);
    }
    for (const y of [-0.24, 0.24]) mesh.face(INK.steel, [-0.5, y - 0.05, 0.02], [0.5, y - 0.05, 0.02], [0.5, y + 0.05, 0.02], [-0.5, y + 0.05, 0.02]);
    return mesh;
  },
  highway: () => patch([INK.darkStone, INK.darkStone, INK.darkStone], 2).face(INK.paper, [-0.3, -0.06, 0.01], [0.2, -0.06, 0.01], [0.2, 0.06, 0.01], [-0.3, 0.06, 0.01]),
  wake: () => new Mesh().face({ color: rgb(COAST_FOAM), kind: PAINT.fixed }, [-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]),

  // ---- Traffic, pointing east ----
  boat: () => sail(hull(INK.darkStone, 0.9, 0.36, 0.14), 0.02, 0.4, [0.3, 0.75], INK.main),
  camel: () => {
    const mesh = new Mesh().block(INK.thatch, 0.6, 0.24, [0.34, 0.6]).block(INK.thatch, 0.22, 0.2, [0.6, 0.76], [-0.04, 0]);
    for (const x of [-0.22, 0.22]) for (const y of [-0.08, 0.08]) mesh.block(INK.thatch, 0.07, 0.07, [0, 0.34], [x, y]);
    return mesh.block(INK.thatch, 0.1, 0.1, [0.5, 0.9], [0.36, 0]).block(INK.thatch, 0.22, 0.12, [0.84, 0.98], [0.44, 0]).block(INK.main, 0.3, 0.34, [0.42, 0.66], [-0.2, 0]);
  },
  wagon: () => {
    const mesh = new Mesh().block(INK.darkStone, 0.9, 0.46, [0.2, 0.36]).gable(INK.paper, INK.paper, 0.8, 0.46, [0.5, 0.85]).block(INK.paper, 0.8, 0.46, [0.36, 0.5]);
    for (const x of [-0.28, 0.28]) for (const y of [-0.27, 0.27]) mesh.block(INK.ink, 0.28, 0.06, [0, 0.28], [x, y]);
    return mesh.block(INK.main, 0.1, 0.5, [0.36, 0.52], [0.42, 0]).block(INK.stone, 0.42, 0.18, [0.22, 0.48], [0.82, 0]).block(INK.stone, 0.12, 0.12, [0.46, 0.66], [1.04, 0]);
  },
  galley: () => {
    const mesh = sail(hull(INK.darkStone, 1.9, 0.5, 0.2), 0.1, 0.8, [0.45, 1.2], INK.main);
    for (let i = -2; i < 3; i++) mesh.box(INK.thatch, [i * 0.24 - 0.03, i * 0.24 + 0.03], [-0.6, 0.6], [0.06, 0.1]);
    return mesh;
  },
  tallShip: () => sail(sail(sail(hull(INK.darkStone, 2.3, 0.6, 0.34), 0.6, 0.7, [0.5, 1.4]), 0, 0.85, [0.5, 1.75]), -0.65, 0.6, [0.6, 1.3], INK.main),
  steamship: () =>
    hull(INK.ink, 2.6, 0.66, 0.34).block(INK.paper, 1.3, 0.44, [0.34, 0.62], [-0.1, 0]).block(INK.paper, 0.5, 0.36, [0.62, 0.82], [0.2, 0])
      .drum(INK.main, 6, [0.13, 0.12], [0.6, 1.25], [-0.1, 0]).drum(INK.main, 6, [0.13, 0.12], [0.6, 1.2], [-0.5, 0]),
  containerShip: () => {
    const mesh = hull(INK.main, 3.4, 0.8, 0.34, INK.darkStone).block(INK.paper, 0.4, 0.66, [0.34, 1.15], [-1.35, 0]);
    const loads = [INK.brick, INK.steel, INK.thatch, INK.war, INK.brick, INK.glass];
    for (let i = 0; i < 4; i++) for (const [row, y] of [-0.17, 0.17].entries()) mesh.block(loads[(i * 2 + row) % 6]!, 0.46, 0.31, [0.34, 0.6 + ((i + row) % 2) * 0.24], [-0.8 + i * 0.5, y]);
    return mesh;
  },
  loco: () => new Mesh().block(INK.ink, 1.1, 0.4, [0.06, 0.2]).block(INK.main, 0.7, 0.34, [0.2, 0.5], [0.2, 0]).block(INK.dark, 0.36, 0.42, [0.2, 0.74], [-0.34, 0]).drum(INK.ink, 5, [0.07, 0.1], [0.5, 0.8], [0.42, 0]),
  car: () => new Mesh().block(INK.ink, 1, 0.34, [0.06, 0.18]).block(INK.brick, 1, 0.42, [0.18, 0.5], [0, 0], INK.darkStone),
  truck: () => new Mesh().block(INK.ink, 1, 0.34, [0, 0.14]).block(INK.main, 0.72, 0.42, [0.14, 0.6], [-0.14, 0]).block(INK.paper, 0.24, 0.4, [0.14, 0.46], [0.36, 0]).block(INK.glass, 0.06, 0.36, [0.3, 0.44], [0.47, 0]),
  plane: () => aircraft(INK.paper, INK.main, 1.3, 1.7, 0.02),
  jet: () => aircraft(INK.paper, INK.main, 1.9, 1.9, 0.5),
  satellite: () => new Mesh().block(INK.main, 0.36, 0.36, [0, 0.36]).block(INK.glass, 0.5, 0.3, [0.16, 0.2], [0.5, 0]).block(INK.glass, 0.5, 0.3, [0.16, 0.2], [-0.5, 0]),
  puff: () => new Mesh().drum(INK.smog, 5, [0.16, 0.3], [0, 0.22]).drum(INK.smog, 5, [0.3, 0.1], [0.22, 0.46]),

  // ---- Places that a carved sprite does not do justice ----
  volcano: () => new Mesh().drum(INK.darkStone, 9, [4.4, 1.2], [-1.5, 4.6], [0, 0], INK.war).drum(INK.stone, 9, [1.35, 1.2], [4.1, 4.75], [0, 0], INK.war).drum(INK.light, 6, [0.7, 0.5], [4.7, 4.8]),
  crater: () => new Mesh().drum(INK.stone, 10, [2.9, 2.2], [-0.6, 0.5], [0, 0], INK.darkStone).drum(INK.ink, 8, [1.5, 1.4], [0.45, 0.52]),
  pyramid: () => new Mesh().drum(INK.thatch, 4, [3.3, 0.5], [DEEP, 3.3]).drum(INK.light, 4, [0.5, 0], [3.3, 3.8]).block(INK.main, 0.5, 0.2, [0, 0.7], [0, 2.3]),
};
