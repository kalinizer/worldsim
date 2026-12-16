import { scatter } from "./heights";

/** What a people can choose, and how many choices there are. A style is one choice of each. */
export const GENES = {
  /** See ROOFS in kit.ts. */
  roof: 16,
  /** What the roof is covered with: the owner's color, tiles, slate, or what the land gives. */
  cover: 8,
  /** The shape of the house below the roof. */
  plan: 8,
  wall: 8,
  trim: 8,
  /** On the ground, on a plinth, on stilts or on steps. */
  base: 4,
  /** What towers end in. */
  top: 8,
  /** How a town is walled. */
  guard: 5,
  /** The shape of a castle. */
  keep: 6,
  /** The shape of a modern tower. */
  tower: 8,
  /** What wanderers live in. */
  camp: 6,
  /** Low, usual or high. */
  height: 3,
  /** How a town lies: round, in a grid, along streets, in courts or in rings. */
  layout: 5,
} as const;

export type Gene = keyof typeof GENES;
export type Style = Readonly<Record<Gene, number>>;
const NAMES = Object.keys(GENES) as Gene[];

/** A temple: the shape, what it is built of, what stands on top and what covers it. */
export const FAITH_GENES = { form: 12, wall: 6, crown: 6, cover: 4, size: 2 } as const;
export type FaithStyle = Readonly<Record<keyof typeof FAITH_GENES, number>>;
const FAITH_NAMES = Object.keys(FAITH_GENES) as (keyof typeof FAITH_GENES)[];

/** A style as a short word, so equal styles share their shapes. */
export const codeOf = (style: Style): string => NAMES.map((name) => style[name].toString(36)).join("");
export const faithCode = (style: FaithStyle): string => FAITH_NAMES.map((name) => style[name].toString(36)).join("");

export function styleOf(code: string): Style {
  return Object.fromEntries(NAMES.map((name, i) => [name, parseInt(code[i]!, 36)])) as Record<Gene, number>;
}

export function faithStyleOf(code: string): FaithStyle {
  return Object.fromEntries(FAITH_NAMES.map((name, i) => [name, parseInt(code[i]!, 36)])) as Record<keyof typeof FAITH_GENES, number>;
}

interface Kin {
  readonly id: number;
  readonly parent: number;
}

/** Daughters build like their mother, with a few habits of their own. */
function inherit<K extends string>(seed: number, id: number, kin: ReadonlyMap<number, Kin>, sizes: Readonly<Record<K, number>>, changes: number): Record<K, number> {
  const line: number[] = [];
  for (let at = id; at && !line.includes(at); at = kin.get(at)?.parent ?? 0) line.unshift(at);
  const names = Object.keys(sizes) as K[];
  const mine = Object.fromEntries(names.map((name, i) => [name, Math.floor(scatter(seed * 31 + (line[0] ?? 0), 301 + i) * sizes[name])])) as Record<K, number>;
  for (const step of line.slice(1)) {
    for (let n = 0; n < changes; n++) {
      const name = names[Math.floor(scatter(seed * 31 + step, 341 + n) * names.length)]!;
      mine[name] = Math.floor(scatter(seed * 31 + step, 361 + n) * sizes[name]);
    }
  }
  return mine;
}

/** How a people builds, wherever it lives. */
export const folkStyle = (seed: number, folk: number, folks: ReadonlyMap<number, Kin>): Style => inherit(seed, folk, folks, GENES, 4);
export const faithStyle = (seed: number, faith: number, faiths: ReadonlyMap<number, Kin>): FaithStyle => inherit(seed + 7001, faith, faiths, FAITH_GENES, 2);

const [JUNGLE, DESERT, TUNDRA, SNOW] = [5, 6, 7, 8] as const;
/** Roofs that hold snow and let no rain off. */
const LEVEL = [11, 12, 13];
/** Roofs made for rain and snow. */
const PITCHED = [0, 1, 2, 5, 6, 7];

/** The same people builds differently in the snow and in the desert. The result also carries the land,
 * because walls and roofs are made of what the land gives. */
export function adapt(style: Style, biome: number, school = 0): Style {
  const here: Record<Gene, number> = { ...style };
  if ((biome === SNOW || biome === TUNDRA) && LEVEL.includes(here.roof)) here.roof = [1, 8, 10][here.roof - 11]!;
  if (biome === DESERT && PITCHED.includes(here.roof)) here.roof = [11, 12, 13, 14, 3, 11][PITCHED.indexOf(here.roof)]!;
  if (biome === JUNGLE && here.base % 2 === 0) here.base = 2;
  if (biome === SNOW && here.base === 2) here.base = 1;
  // Every town belongs to one of three schools of building, which differ in one habit.
  if (school === 1) here.cover = (here.cover + 3) % GENES.cover;
  if (school === 2) here.trim = (here.trim + 3) % GENES.trim;
  return here;
}

/** How poor families build: a simple house under whatever grows nearby. */
export const humble = (style: Style): Style => ({ ...style, cover: 6 + (style.cover % 2), trim: 0, height: 0, plan: [0, 1, 0, 0, 0, 5, 0, 0][style.plan]!, wall: (style.wall + 1) % GENES.wall });

/** How rich families build: higher, with a tower or a wing, and more ornament. */
export const grand = (style: Style): Style => ({ ...style, height: 2, plan: [7, 1, 6, 3, 2, 7, 6, 7][style.plan]!, trim: style.trim === 0 ? 7 : style.trim, cover: style.cover < 4 ? 3 - style.cover : style.cover });
