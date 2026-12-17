import { scatter } from "./heights";
import { CULTURES, TRADITIONS } from "./traditions";

/** What a people can choose, and how many choices there are. A style is one choice of each. */
export const GENES = {
  /** See ROOFS in kit.ts. */
  roof: 23,
  /** What the roof is covered with: the owner's color, tiles, slate, or what the land gives. */
  cover: 10,
  /** The shape of the house below the roof. */
  plan: 8,
  /** The first eight follow the land, the rest are the same everywhere. */
  wall: 16,
  trim: 12,
  /** On the ground, on a plinth, on stilts or on steps. */
  base: 4,
  /** What towers end in. */
  top: 10,
  /** How a town is walled. */
  guard: 5,
  /** The shape of a castle. */
  keep: 14,
  /** The shape of a modern tower. */
  tower: 9,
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
export const FAITH_GENES = { form: 16, wall: 6, crown: 6, cover: 4, size: 2 } as const;
export type FaithGene = keyof typeof FAITH_GENES;
export type FaithStyle = Readonly<Record<FaithGene, number>>;
const FAITH_NAMES = Object.keys(FAITH_GENES) as FaithGene[];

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
  /** 0 to 17, see traditions.ts. */
  readonly culture?: number;
}

const choose = (list: readonly number[] | undefined, count: number, roll: number): number => (list ? list[Math.floor(roll * list.length)]! : Math.floor(roll * count));

/** Everyone builds in the tradition of their culture. Daughters build like their mother, with a few habits of their own.
 * What grows up in another culture takes over its ways. */
function inherit<K extends string>(
  seed: number, id: number, kin: ReadonlyMap<number, Kin>, sizes: Readonly<Record<K, number>>, ways: (culture: number) => Readonly<Partial<Record<K, readonly number[]>>>, changes: number,
): Record<K, number> {
  const line: number[] = [];
  for (let at = id; at && !line.includes(at); at = kin.get(at)?.parent ?? 0) line.unshift(at);
  const names = Object.keys(sizes) as K[];
  const root = line[0] ?? 0;
  let culture = cultureOf(seed, root, kin);
  let way = ways(culture);
  const mine = Object.fromEntries(names.map((name, i) => [name, choose(way[name], sizes[name], scatter(seed * 31 + root, 301 + i))])) as Record<K, number>;
  for (const step of line.slice(1)) {
    const now = kin.get(step)?.culture ?? culture;
    const moved = now !== culture;
    culture = now;
    way = ways(culture);
    for (let n = 0; n < (moved ? names.length : changes); n++) {
      const name = moved ? names[n]! : names[Math.floor(scatter(seed * 31 + step, 341 + n) * names.length)]!;
      mine[name] = choose(way[name], sizes[name], scatter(seed * 31 + step, 361 + n));
    }
  }
  return mine;
}

const cultureOf = (seed: number, id: number, kin: ReadonlyMap<number, Kin>): number => kin.get(id)?.culture ?? Math.floor(scatter(seed * 31 + id, 299) * CULTURES);

/** How a people builds, wherever it lives. */
export const folkStyle = (seed: number, folk: number, folks: ReadonlyMap<number, Kin>): Style => inherit(seed, folk, folks, GENES, (culture) => TRADITIONS[culture % CULTURES]!.style, 4);
export const faithStyle = (seed: number, faith: number, faiths: ReadonlyMap<number, Kin>): FaithStyle => inherit(seed + 7001, faith, faiths, FAITH_GENES, (culture) => TRADITIONS[culture % CULTURES]!.faith, 2);

const [JUNGLE, DESERT, TUNDRA, SNOW] = [5, 6, 7, 8] as const;
/** Roofs that hold snow and let no rain off. */
const LEVEL = [11, 12, 13, 19, 20, 21];
/** Roofs made for rain and snow. */
const PITCHED = [0, 1, 2, 5, 6, 7, 22];

/** The same people builds differently in the snow and in the desert. The result also carries the land,
 * because walls and roofs are made of what the land gives. */
export function adapt(style: Style, biome: number, school = 0, culture = -1): Style {
  const here: Record<Gene, number> = { ...style };
  if ((biome === SNOW || biome === TUNDRA) && LEVEL.includes(here.roof)) here.roof = [1, 8, 10, 10, 14, 14][LEVEL.indexOf(here.roof)]!;
  if (biome === DESERT && PITCHED.includes(here.roof)) here.roof = [11, 12, 13, 14, 3, 11, 3][PITCHED.indexOf(here.roof)]!;
  if (biome === JUNGLE && here.base % 2 === 0) here.base = 2;
  if (biome === SNOW && here.base === 2) here.base = 1;
  // Every town belongs to one of three schools of building, which differ in one habit.
  const ways = TRADITIONS[culture]?.style;
  const next = (gene: "cover" | "trim") => {
    const list = ways?.[gene];
    return list ? (list.find((choice) => choice !== here[gene]) ?? here[gene]) : (here[gene] + 3) % GENES[gene];
  };
  if (school === 1) here.cover = next("cover");
  if (school === 2) here.trim = next("trim");
  return here;
}

/** Simpler roofs and walls for those who cannot pay for the real thing. */
const PLAIN_ROOFS: Readonly<Record<number, number>> = { 16: 4, 17: 10, 18: 4, 20: 11, 21: 11, 22: 0 };
const PLAIN_WALLS = [9, 10, 9, 9, 9, 9, 11, 9] as const;

/** How poor families build: a simple house under whatever grows nearby. */
export const humble = (style: Style): Style => ({
  ...style, roof: PLAIN_ROOFS[style.roof] ?? style.roof, cover: style.cover === 9 ? 9 : 6 + (style.cover % 2), trim: style.trim === 9 ? 9 : 0, height: 0,
  plan: [0, 1, 0, 0, 0, 5, 0, 0][style.plan]!, wall: style.wall < 8 ? (style.wall + 1) % 8 : PLAIN_WALLS[style.wall - 8]!,
});

/** How rich families build: higher, with a tower, a wing or a court, and more ornament. */
export const grand = (style: Style): Style => ({
  ...style, height: 2, plan: style.roof >= 16 ? (style.plan === 6 ? 2 : 6) : [7, 1, 6, 3, 2, 7, 6, 7][style.plan]!, trim: style.trim === 0 ? 7 : style.trim,
  cover: style.cover < 4 ? 3 - style.cover : style.cover,
});
