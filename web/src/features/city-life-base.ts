import { formatYear } from "../year";
import { GOOD_JOBS, JOBS } from "./city-life-ages";
import { DRESS, FOOD, PETS } from "./city-life-culture";
import { hash } from "./city-life-hash";
import type { TownContext } from "./city-life-types";

export const year = (n: number): string => formatYear(n);

export const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

export type Climate = "cold" | "hot" | "mild";

export function climateOf(biome: number): Climate {
  if (biome === 7 || biome === 8 || biome === 9) return "cold";
  if (biome === 5 || biome === 6) return "hot";
  return "mild";
}

/** The culture row of a table, safe for any culture number. */
export function row<T>(table: readonly T[], culture: number): T {
  return table[((culture % table.length) + table.length) % table.length]!;
}

export const foodOf = (culture: number): { grain: string; side: string; drink: string } => {
  const [grain, side, drink] = row(FOOD, culture);
  return { grain, side, drink };
};

export const dressOf = (culture: number): { cloth: string; warm: string; head: string } => {
  const [cloth, warm, head] = row(DRESS, culture);
  return { cloth, warm, head };
};

export const petsOf = (culture: number): readonly string[] => row(PETS, culture);

/** The main crop from the core's record, or null when the core has not said. */
export const stapleOf = (ctx: Pick<TownContext, "life">): string | null => {
  const staple = ctx.life?.staple.trim();
  return staple ? staple : null;
};

const GOOD_FROM: Readonly<Record<string, number>> = { Coal: 3, Oil: 4, "Rare earths": 5 };

/** What a person of this age may do for a living in this town. Jobs of the town's own goods are likelier. */
export function jobsOf(ctx: Pick<TownContext, "civAge" | "river" | "coast" | "goods">): string[] {
  const common = JOBS.filter((job) => job.from <= ctx.civAge && (job.to === null || job.to >= ctx.civAge) && (job.needs !== "coast" || ctx.coast) && (job.needs !== "river" || ctx.river)).map((job) => job.name);
  const own = ctx.goods.filter((good) => ctx.civAge >= (GOOD_FROM[good] ?? 0) && GOOD_JOBS[good]).map((good) => GOOD_JOBS[good]!);
  return [...common, ...own, ...own, ...own];
}

/** Work that is gone now, and work that is new in this age. */
export function jobChanges(ctx: Pick<TownContext, "civAge" | "river" | "coast">): { gone: string[]; fresh: string[] } {
  const ok = (needs?: "coast" | "river"): boolean => (needs !== "coast" || ctx.coast) && (needs !== "river" || ctx.river);
  return {
    gone: JOBS.filter((job) => job.to !== null && job.to < ctx.civAge && ok(job.needs)).map((job) => job.name),
    fresh: JOBS.filter((job) => job.from === ctx.civAge && ok(job.needs)).map((job) => job.name),
  };
}

/** Expected years of life in the town's realm at a year, from the core's record kept for every decade. Null when it is not on record. */
export function lifeAt(ctx: Pick<TownContext, "life" | "lifeYear">, at: number): number | null {
  const life = ctx.life;
  if (!life) return null;
  const back = Math.floor((ctx.lifeYear - at) / 10);
  if (back <= 0) return life.lifeExpectancy;
  const value = life.lifeHistory[life.lifeHistory.length - 1 - back];
  return value ?? null;
}

const KIN = ["uncle", "sister", "two cousins", "grandmother", "neighbor's whole family", "brother", "aunt", "closest friend"];
const KIN_A = ["an uncle", "a sister", "two cousins", "a grandmother", "a neighbor's whole family", "a brother", "an aunt", "a close friend"];

/** A relative, chosen by the seed: bare for "my ...", with an article for "lost ...". */
export function relative(...seed: number[]): { bare: string; some: string } {
  const i = hash(...seed) % KIN.length;
  return { bare: KIN[i]!, some: KIN_A[i]! };
}
