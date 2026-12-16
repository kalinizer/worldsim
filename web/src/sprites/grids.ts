// Sprites as rows of text, one character per pixel. The characters are explained in docs/art-direction.md.

const CAMP = [
  "................",
  ".......1.1......",
  "........1.......",
  ".......141......",
  ".......141......",
  "......14441.....",
  "......14441.....",
  ".....1441441....",
  ".....1441441....",
  "....144111441...",
  "....144111441...",
  "...14411111441..",
  "...15511111551..",
  "..1555111115551.",
  "..1111111111111.",
  "................",
];

const VILLAGE = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "....11..........",
  "...1441.........",
  "..144441..11....",
  ".14444441.1551..",
  ".11111111155551.",
  "..122221.155551.",
  "..121121.122221.",
  "..121121.121121.",
  "..111111.111111.",
  "................",
];

const TOWN = [
  "................",
  "................",
  "................",
  "................",
  ".......11.......",
  "......1551......",
  ".....155551.....",
  "....15555551....",
  "....11222211....",
  "..11.122221.11..",
  ".15511211211551.",
  "1555511111155551",
  "122221....122221",
  "121121....121121",
  "111111....111111",
  "................",
];

const WALLED_TOWN = [
  "................",
  "................",
  "................",
  "................",
  ".......11.......",
  "......1551......",
  "..11.155551.11..",
  ".15515555551551.",
  ".12211222211221.",
  ".12211211211221.",
  "1313131111313131",
  "1333333113333331",
  "1333331111333331",
  "1888881111888881",
  "1111111..1111111",
  "................",
];

const CASTLE = [
  "................",
  "...155.....155..",
  "...155.....155..",
  "...1.......1....",
  ".11311...11311..",
  ".1333111113331..",
  ".1313133313131..",
  ".1333133313331..",
  ".1333133313331..",
  ".1313155513131..",
  ".1333155513331..",
  ".1333133313331..",
  ".1888111118881..",
  ".1888111118881..",
  ".1111111111111..",
  "................",
];

// The later and variant sprites are put together from a few parts (house, tower, dome, tree) so that
// every one keeps the same outline and the same light, from the top left. They are still plain grids.

type Pixels = string[][];

const canvas = (): Pixels => Array.from({ length: 16 }, () => Array<string>(16).fill("."));
const put = (p: Pixels, x: number, y: number, c: string): void => {
  if (p[y]?.[x] !== undefined) p[y]![x] = c;
};
const fill = (p: Pixels, x: number, y: number, w: number, h: number, c: string): void => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(p, x + i, y + j, c);
};
/** A rectangle with an ink outline. */
const box = (p: Pixels, x: number, y: number, w: number, h: number, c: string): void => {
  fill(p, x, y, w, h, "1");
  fill(p, x + 1, y + 1, w - 2, h - 2, c);
};
/** A gable roof sitting on a wall whose top row is `top`. */
const roof = (p: Pixels, x: number, top: number, w: number, c: string): void => {
  for (let r = 0; ; r++) {
    const left = x + r;
    const right = x + w - 1 - r;
    const y = top - 1 - r;
    if (right - left < 2) {
      fill(p, left, y, right - left + 1, 1, "1");
      return;
    }
    fill(p, left + 1, y, right - left - 1, 1, c);
    put(p, left, y, "1");
    put(p, right, y, "1");
  }
};
/** Wall, roof and windows. Paper walls get ink windows, others get glass. */
const house = (p: Pixels, x: number, bottom: number, w: number, h: number, wall: string, roofColor: string): void => {
  const top = bottom - h + 1;
  box(p, x, top, w, h, wall);
  roof(p, x, top, w, roofColor);
  for (let cx = x + 1; h >= 4 && cx <= x + w - 2; cx += 2) put(p, cx, top + 1, wall === "2" ? "1" : "b");
};
const tree = (p: Pixels, x: number, bottom: number): void => {
  fill(p, x + 1, bottom, 2, 1, "1");
  box(p, x, bottom - 4, 4, 4, "7");
  put(p, x, bottom - 4, ".");
  put(p, x + 3, bottom - 4, ".");
};
/** A dome whose rows are inset by `insets`, from the top. */
const dome = (p: Pixels, x: number, top: number, w: number, insets: number[], c: string): void => {
  insets.forEach((inset, i) => {
    const left = x + inset;
    const right = x + w - 1 - inset;
    fill(p, left, top + i, right - left + 1, 1, i === 0 ? "1" : c);
    if (i > 0) {
      put(p, left, top + i, "1");
      put(p, right, top + i, "1");
    }
  });
};
/** A tower with a window grid. Lit windows on the left column, the way light falls. */
const tower = (p: Pixels, x: number, top: number, bottom: number, w: number, body: string): void => {
  box(p, x, top, w, bottom - top + 1, body);
  for (let y = top + 1; y < bottom; y += 2) {
    put(p, x + 1, y, "c");
    if (w > 4 && y % 4 === top % 4) put(p, x + 2, y, "c");
  }
};
const chimney = (p: Pixels, x: number, top: number, bottom: number): void => {
  box(p, x, top, 3, bottom - top + 1, "9");
  put(p, x + 1, top - 1, "8");
  put(p, x + 2, top - 2, "3");
  put(p, x, top - 3, "8");
};
const pylon = (p: Pixels, x: number, bottom: number): void => {
  fill(p, x + 1, bottom - 10, 1, 11, "1");
  fill(p, x, bottom - 9, 3, 1, "1");
  fill(p, x, bottom - 6, 3, 1, "1");
  put(p, x, bottom - 3, "1");
  put(p, x + 2, bottom - 3, "1");
};
const turbine = (p: Pixels, x: number, bottom: number): void => {
  fill(p, x, bottom - 9, 1, 9, "a");
  fill(p, x - 1, bottom, 3, 1, "1");
  for (const [dx, dy] of [[0, -1], [0, -2], [0, -3], [-1, 1], [-2, 2], [1, 1], [2, 2]] as const) put(p, x + dx, bottom - 10 + dy, "1");
  put(p, x, bottom - 10, "a");
};
const rows = (p: Pixels): string[] => p.map((row) => row.join(""));

const CAMP_OUTPOST = (() => {
  const p = canvas();
  fill(p, 11, 3, 1, 11, "1");
  fill(p, 10, 5, 3, 1, "1");
  put(p, 11, 2, "c");
  house(p, 1, 14, 8, 6, "a", "5");
  fill(p, 3, 12, 2, 2, "2");
  put(p, 7, 12, "c");
  fill(p, 10, 14, 5, 1, "1");
  return rows(p);
})();

const VILLAGE_B = (() => {
  const p = canvas();
  tree(p, 1, 14);
  house(p, 6, 14, 8, 6, "2", "5");
  fill(p, 10, 12, 2, 2, "4");
  return rows(p);
})();

const VILLAGE_BRICK = (() => {
  const p = canvas();
  house(p, 1, 14, 6, 5, "9", "5");
  house(p, 8, 14, 7, 6, "9", "5");
  put(p, 12, 6, "1");
  put(p, 12, 5, "1");
  put(p, 13, 3, "8");
  put(p, 12, 4, "3");
  return rows(p);
})();

const VILLAGE_MODERN = (() => {
  const p = canvas();
  fill(p, 2, 8, 1, 7, "1");
  fill(p, 5, 8, 1, 7, "1");
  fill(p, 2, 11, 4, 1, "1");
  box(p, 1, 3, 6, 5, "a");
  put(p, 2, 4, "2");
  put(p, 3, 4, "2");
  house(p, 8, 14, 7, 6, "2", "5");
  return rows(p);
})();

const VILLAGE_TURBINE = (() => {
  const p = canvas();
  turbine(p, 3, 14);
  house(p, 7, 14, 8, 6, "9", "5");
  fill(p, 11, 12, 2, 2, "c");
  return rows(p);
})();

const TOWN_B = (() => {
  const p = canvas();
  house(p, 2, 14, 7, 7, "2", "5");
  house(p, 9, 14, 6, 5, "2", "5");
  fill(p, 4, 12, 3, 2, "4");
  put(p, 5, 12, "1");
  return rows(p);
})();

const TOWN_BRICK = (() => {
  const p = canvas();
  house(p, 1, 14, 7, 5, "9", "5");
  box(p, 9, 6, 5, 9, "9");
  roof(p, 9, 6, 5, "5");
  fill(p, 11, 1, 1, 3, "1");
  put(p, 10, 2, "1");
  put(p, 12, 2, "1");
  put(p, 11, 8, "c");
  put(p, 11, 12, "1");
  put(p, 11, 13, "1");
  return rows(p);
})();

const TOWN_MODERN = (() => {
  const p = canvas();
  house(p, 1, 14, 6, 5, "2", "5");
  house(p, 7, 14, 5, 6, "9", "5");
  pylon(p, 12, 14);
  return rows(p);
})();

const WALLED_OLD = (() => {
  const p = canvas();
  house(p, 1, 9, 5, 4, "9", "5");
  house(p, 10, 9, 5, 4, "9", "5");
  box(p, 6, 3, 4, 7, "2");
  roof(p, 6, 3, 4, "5");
  put(p, 7, 5, "c");
  put(p, 8, 5, "c");
  box(p, 0, 10, 16, 5, "3");
  fill(p, 1, 13, 14, 1, "8");
  for (const x of [1, 3, 5, 10, 12, 14]) put(p, x, 9, "1");
  box(p, 6, 11, 4, 4, "8");
  return rows(p);
})();

const CASTLE_OLD = (() => {
  const p = canvas();
  house(p, 1, 14, 5, 4, "9", "5");
  house(p, 11, 14, 5, 4, "9", "5");
  box(p, 5, 3, 6, 12, "3");
  fill(p, 6, 12, 4, 2, "8");
  for (const x of [5, 7, 9]) put(p, x, 2, "1");
  put(p, 8, 6, "1");
  put(p, 7, 8, "1");
  fill(p, 8, 0, 1, 3, "1");
  fill(p, 9, 0, 3, 2, "5");
  return rows(p);
})();

const CITY = (() => {
  const p = canvas();
  house(p, 2, 11, 4, 4, "9", "5");
  house(p, 10, 11, 4, 4, "9", "5");
  house(p, 1, 14, 5, 5, "9", "5");
  house(p, 10, 14, 5, 5, "9", "5");
  box(p, 5, 7, 6, 8, "2");
  dome(p, 5, 4, 6, [2, 1, 0], "5");
  put(p, 7, 3, "1");
  put(p, 6, 9, "1");
  put(p, 9, 9, "1");
  fill(p, 7, 12, 2, 2, "1");
  return rows(p);
})();

const CITY_MODERN = (() => {
  const p = canvas();
  tower(p, 1, 5, 14, 4, "b");
  tower(p, 11, 7, 14, 4, "a");
  box(p, 5, 8, 6, 7, "2");
  dome(p, 5, 5, 6, [2, 1, 0], "5");
  put(p, 7, 4, "1");
  put(p, 8, 10, "c");
  fill(p, 7, 12, 2, 2, "1");
  fill(p, 1, 3, 3, 1, "5");
  put(p, 0, 3, "1");
  put(p, 4, 3, "1");
  fill(p, 1, 4, 3, 1, "1");
  return rows(p);
})();

const FACTORY = (() => {
  const p = canvas();
  chimney(p, 2, 3, 11);
  chimney(p, 10, 1, 11);
  box(p, 1, 9, 13, 6, "9");
  for (const x of [1, 5, 9]) roof(p, x, 9, 5, "5");
  for (const x of [3, 5, 7, 9, 11]) put(p, x, 11, "b");
  fill(p, 7, 13, 1, 1, "1");
  return rows(p);
})();

const METROPOLIS = (() => {
  const p = canvas();
  tower(p, 2, 6, 11, 4, "b");
  tower(p, 10, 4, 11, 4, "b");
  tower(p, 6, 1, 11, 4, "a");
  box(p, 1, 12, 14, 3, "5");
  put(p, 7, 0, "1");
  return rows(p);
})();

const METROPOLIS_DOME = (() => {
  const p = canvas();
  dome(p, 1, 8, 4, [1, 0, 0, 0], "b");
  dome(p, 11, 8, 4, [1, 0, 0, 0], "b");
  dome(p, 3, 5, 10, [3, 2, 1, 1, 0, 0, 0], "b");
  fill(p, 7, 0, 2, 5, "a");
  put(p, 7, 5, "1");
  put(p, 7, 0, "c");
  put(p, 5, 7, "2");
  put(p, 6, 6, "2");
  for (const [x, y] of [[7, 8], [9, 9], [6, 10]] as const) put(p, x, y, "c");
  box(p, 1, 12, 14, 3, "5");
  return rows(p);
})();

/** Every settlement grid, for the contact sheet and the tests. */
export const ALL_SETTLEMENT_GRIDS = {
  CAMP, CAMP_OUTPOST, VILLAGE, VILLAGE_B, VILLAGE_BRICK, VILLAGE_MODERN, VILLAGE_TURBINE, TOWN, TOWN_B, TOWN_BRICK,
  TOWN_MODERN, WALLED_TOWN, WALLED_OLD, CASTLE, CASTLE_OLD, CITY, CITY_MODERN, FACTORY, METROPOLIS, METROPOLIS_DOME,
} as const;

/** Indexed by settlement size code: camp, village, town, walled town, castle, city, factory city, metropolis. */
export const SETTLEMENTS = [CAMP, VILLAGE, TOWN, WALLED_TOWN, CASTLE, CITY, FACTORY, METROPOLIS] as const;

/** Ages 0 to 3 look alike; every later age has its own group, so the texture key changes only when the look can. */
export function ageGroup(age: number): number {
  return Math.max(0, Math.min(4, Math.floor(age) - 3));
}

/** Two looks per id, so neighbours differ. Always 0 or 1. */
export function variantOf(id: number): number {
  return (Math.imul(id + 1, 0x9e3779b1) >>> 28) & 1;
}

/** Picks the grid for a settlement size (0 to 7), the owner's age (0 to 7) and a variant (0 or 1). */
export function settlementGrid(size: number, age: number, variant: number): readonly string[] {
  const group = ageGroup(age);
  const v = variant & 1;
  const old = group === 0;
  switch (Math.max(0, Math.min(7, Math.floor(size)))) {
    case 0:
      return old ? CAMP : CAMP_OUTPOST;
    case 1:
      if (old) return v ? VILLAGE_B : VILLAGE;
      return [VILLAGE_BRICK, VILLAGE_MODERN, VILLAGE_MODERN, VILLAGE_TURBINE, VILLAGE_TURBINE][group]!;
    case 2:
      if (old) return v ? TOWN_B : TOWN;
      return group < 3 ? (v ? TOWN_MODERN : TOWN_BRICK) : v ? TOWN_BRICK : TOWN_MODERN;
    case 3:
      return old ? WALLED_TOWN : WALLED_OLD;
    case 4:
      return old ? CASTLE : CASTLE_OLD;
    case 5:
      return group < 2 ? CITY : CITY_MODERN;
    case 6:
      return FACTORY;
    default:
      return group === 4 ? METROPOLIS_DOME : METROPOLIS;
  }
}

export const MARKERS = {
  flag: ["..1.....", "..1555..", "..15555.", "..1555..", "..1.....", "..1.....", "..1.....", "........"],
  battle: ["55....55", "155..551", ".155551.", "..1551..", ".155551.", "155..551", "41....14", "1......1"],
  callout: ["..1111..", ".122221.", ".122121.", ".122121.", ".122221.", ".122121.", "..1221..", "...11..."],
  ruin: ["........", ".1..1...", ".31.31..", ".31.331.", ".33.331.", "1331.331", "13331331", "11111111"],
} as const;

/** Adds the capital flag on top of a settlement sprite, with its pole on the highest pixels. */
export function withFlag(grid: readonly string[]): string[] {
  const top = grid.findIndex((row) => /[^.]/.test(row));
  const flag = MARKERS.flag.slice(0, 7).map((row) => `.....${row}...`);
  // The flag may reuse empty rows of the sprite, but the result never loses any.
  const body = grid.slice(top);
  // Join the pole to the roof when the roof has a gap in the middle, as on the castle.
  const gap = body.findIndex((row) => row[7] !== ".");
  const joined = body.map((row, y) => (y < gap ? `${row.slice(0, 7)}1${row.slice(8)}` : row));
  return [...flag, ...joined];
}
