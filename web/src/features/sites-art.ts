// Sprites for ruins, wonders, temples and other things that stand on the map, as rows of text.
// Characters follow docs/art-direction.md. 5 and 6 are the owner's colors. Rows are padded and
// centered into the sprite size, so a row may be shorter than the widest one.

/** Centers a drawing in a w x h box, resting on the bottom edge. */
export function fit(rows: readonly string[], w = 16, h = 16): string[] {
  const widest = Math.max(...rows.map((row) => row.length));
  const left = Math.floor((w - widest) / 2);
  const out = rows.map((row) => ".".repeat(left) + row.padEnd(widest, ".") + ".".repeat(w - left - widest));
  return [...Array.from({ length: h - out.length }, () => ".".repeat(w)), ...out];
}

function center(row: string, w = 16): string {
  const left = Math.floor((w - row.length) / 2);
  return ".".repeat(left) + row + ".".repeat(w - left - row.length);
}

function pyramid(): string[] {
  const rows = [center("5")];
  for (let i = 0; i < 7; i++) rows.push(center(`1${"4".repeat(i)}${"3".repeat(i)}1`));
  rows.push("1".repeat(16));
  return fit(rows);
}

/** A tier of a stepped tower: outline, sand, and a stair in the middle. */
function tier(w: number): string {
  const side = Math.max(0, (w - 4) / 2);
  return `1${"4".repeat(side)}22${"4".repeat(side)}1`;
}

function ziggurat(): string[] {
  return fit([center("55"), center("1221"), center(tier(6)), center(tier(8)), center(tier(10)), center(tier(12)), center(tier(14)), "1".repeat(16)]);
}

function library(): string[] {
  const roof = [".......11.......", "......1221......", ".....122221.....", "....12255221...."];
  const columns = ".12.12.12.12.12.";
  return fit([...roof, "1111111111111111", columns, columns, columns, columns, "1333333333333331", "1111111111111111"]);
}

const COLOSSUS = [
  "....c.....",
  "...1c1....",
  "...111....",
  "..14441...",
  ".1144411..",
  ".1.14441.1",
  "...15551..",
  "...15551..",
  "...15551..",
  "...14141..",
  "...14141..",
  "..1444441.",
  ".122222221",
  ".111111111",
];

const LIGHTHOUSE = [
  "c..cc..c",
  "..1cc1..",
  ".111111.",
  "..1221..",
  "..1dd1..",
  "..1221..",
  "..1dd1..",
  "..1221..",
  "..1dd1..",
  ".122221.",
  ".122221.",
  "11111111",
  "eeeeeeee",
];

const CATHEDRAL = [
  "..1..........1..",
  ".121........121.",
  ".121...11...121.",
  ".1231.1221.1321.",
  ".1231.1551.1321.",
  ".1231.1221.1321.",
  ".1221.1dd1.1221.",
  ".1221122221221..",
  ".1b21.1221.12b1.",
  ".1221.1221.1221.",
  ".1221.1221.1221.",
  ".1b21.1221.12b1.",
  "111111111111111.",
];

const TOWER = [
  "...c....",
  "...1....",
  "..1a1...",
  "..1a1...",
  "..1a1...",
  ".1a1a1..",
  ".1aaa1..",
  ".1a1a1..",
  "1a1a1a1.",
  "1aaaaa1.",
  "1a1a1a1.",
  "1a1.1a1.",
  "1a1.1a1.",
  "1a1.1a1.",
  "1111111.",
];

const GARDENS = [
  ".....7777.......",
  "...777777.7.....",
  "..1111111111....",
  "..1333333331.77.",
  ".777777777777...",
  ".1111111111111..",
  ".1333333333331..",
  "77777777777777..",
  "111111111111111.",
  "133333333333331.",
  "1111111111111111",
].map((row, i) => (i === 3 ? "..1333333331.77." : row));

const SPIRE = [
  "...c...",
  "...1...",
  "..1b1..",
  "..1b1..",
  "..1b1..",
  ".1bcb1.",
  ".1bcb1.",
  ".1bcb1.",
  ".1bbb1.",
  ".1bcb1.",
  "1bbcbb1",
  "1bbbbb1",
  "1111111",
];

const PALACE = [
  "..5.....5.....5.",
  ".161...161...161",
  "1b6b1.1b6b1.1b6b",
  "1bbb11bbbbb11bbb",
  "1111111111111111",
  "1b2b2b2b2b2b2b21",
  "1222222112222221",
  "1b2b2b1dd1b2b2b1",
  "1111111dd1111111",
].map((row) => row.slice(0, 16));

const OBSERVATORY = [
  "....1111....",
  "..11bbbb11..",
  ".1bbbbcb221.",
  ".1bbbbcb2.1.",
  "11222222221.",
  ".1222222221.",
  ".1221111221.",
  ".1221dd1221.",
  "111111111111",
];

const TEMPLE = [
  "....55....",
  "..115511..",
  ".11222211.",
  "1111111111",
  ".12.12.12.",
  ".12.12.12.",
  ".12.12.12.",
  "1333333331",
  "1111111111",
];

const OBELISK = [
  "...5...",
  "..151..",
  "..1c1..",
  "..121..",
  "..121..",
  "..131..",
  "..131..",
  ".1331..",
  ".1331..",
  ".13331.",
  "1133311",
  "1222221",
  "1111111",
];

const ARCH = [
  "..55555555..",
  ".1222222221.",
  "122222222221",
  "123311113321",
  "123111111321",
  "121.....1321",
  "121.....1321",
  "121.....1321",
  "111.....1111",
];

const COLUMN = [
  "..5...",
  ".151..",
  ".121..",
  "..121.",
  "..131.",
  "..131.",
  "..131.",
  "..131.",
  ".1331.",
  "133331",
  "122221",
  "111111",
];

const RUINS = [
  [
    "..11.......11.",
    ".1331..11.1331",
    ".1431.1331.141",
    ".1431.1341.141",
    ".1431.1341.141",
    "11143111341111",
    "18888333388861",
    ".1111111111111",
  ],
  [
    ".11........11...",
    "1331.1111.1331..",
    "1431.1331.1431..",
    "1431.1.1..1411..",
    "11111.1.1.11111.",
    "1888311311383661",
    ".11111111111111.",
  ],
  [
    "....11..........",
    "...1331....11...",
    "..1443311..1331.",
    "..1.1..1.1.1.1..",
    ".11.1..1.11.1.1.",
    "1888311183331661",
    ".11111111111111.",
  ],
];

const DIG = [
  ".5555.........",
  ".5551.........",
  "..1...........",
  "..1...44......",
  "..1..4444.44..",
  ".111111111111.",
  "18888888888881",
  ".111111111111.",
];

const DAM = [
  "1111111111111111",
  "1333333333333331",
  "1222222222222221",
  "e1222222222222e1".slice(0, 16),
  "eee12222222221ee",
  "eeee111111111eee",
];

const LAUNCH_PAD = [
  "....d....",
  "...1d1...",
  "..1a2a1..",
  "..1a2a1..",
  "..1a5a1..",
  "..1a5a1..",
  "..1aaa1..",
  ".1a1a1a1.",
  "81a.1.a18",
  "88aaaaa88",
  "8888888888".slice(0, 9),
];

const VOLCANO = [
  "......1dd1......",
  ".....1dccd1.....",
  ".....138831.....",
  "....13888831....",
  "...1388888831...",
  "..13888d8888831.",
  "..138888388831..",
  ".13888888888831.",
  ".18888888888881.",
  "1888888888888881",
  "1111111111111111",
];

const CRATER = [
  "...11111111...",
  ".113888888311.",
  "13888111111883",
  "1388118dd81183",
  "13888111111883",
  ".113888888311.",
  "...11111111...",
];

/** Smoke over the crater: four frames, drawn on rows above the cone. */
const PUFFS: readonly (readonly [number, number, string])[][] = [
  [[7, 3, "3"], [8, 3, "3"], [8, 2, "8"]],
  [[7, 2, "3"], [8, 2, "3"], [9, 3, "8"], [7, 3, "8"]],
  [[8, 1, "3"], [7, 2, "8"], [9, 2, "3"], [8, 3, "3"]],
  [[9, 0, "8"], [8, 1, "3"], [7, 1, "8"], [8, 2, "3"], [9, 2, "8"]],
];

function volcano(frame: number): string[] {
  const rows = fit(VOLCANO).map((row) => [...row]);
  if (frame >= 0) for (const [x, y, c] of PUFFS[frame % PUFFS.length]!) rows[y]![x] = c;
  return rows.map((row) => row.join(""));
}

export const WONDER_LOOKS = ["pyramid", "ziggurat", "colossus", "lighthouse", "library", "cathedral", "tower", "gardens", "spire", "palace", "observatory"] as const;

/** Every look by name. Volcanoes have a still picture and four smoking ones. */
export const LOOKS: Readonly<Record<string, readonly string[]>> = {
  pyramid: pyramid(),
  ziggurat: ziggurat(),
  colossus: fit(COLOSSUS),
  lighthouse: fit(LIGHTHOUSE),
  library: library(),
  cathedral: fit(CATHEDRAL),
  tower: fit(TOWER),
  gardens: fit(GARDENS),
  spire: fit(SPIRE),
  palace: fit(PALACE),
  observatory: fit(OBSERVATORY),
  temple: fit(TEMPLE, 16, 12),
  obelisk: fit(OBELISK, 16, 13),
  arch: fit(ARCH, 16, 10),
  column: fit(COLUMN, 16, 12),
  ruin0: fit(RUINS[0]!, 16, 8),
  ruin1: fit(RUINS[1]!, 16, 7),
  ruin2: fit(RUINS[2]!, 16, 7),
  dig: fit(DIG, 16, 8),
  dam: fit(DAM, 16, 6),
  launchPad: fit(LAUNCH_PAD, 12, 12),
  volcano: volcano(-1),
  crater: fit(CRATER, 16, 7),
};

export const VOLCANO_FRAMES: readonly (readonly string[])[] = [0, 1, 2, 3].map(volcano);
