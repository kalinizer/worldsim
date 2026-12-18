import { formatYear } from "../year";
import { GOOD_JOBS, JOBS } from "./city-life-ages";
import { DRESS, FOOD, PETS } from "./city-life-culture";
import type { Fact } from "./city-life-facts";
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

/** How early or late a realm is with a change: 0 slow, 1 average, 2 quick. Different realms differ. */
export function pace(civId: number, topic: number): number {
  return hash(civId, topic) % 3;
}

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

const EXPECT = [28, 30, 32, 38, 50, 72, 79, 83];

/** Years a newborn could hope for, from the age alone. Fractions of an age blend. */
export function baseExpectancy(age: number): number {
  const low = Math.max(0, Math.min(7, Math.floor(age)));
  const high = Math.min(7, low + 1);
  return EXPECT[low]! + (EXPECT[high]! - EXPECT[low]!) * (age - low);
}

const BLOW: Readonly<Record<string, number>> = { plague: 9, famine: 6, drought: 3, flood: 2, quake: 3, ash: 3, fire: 1.5, sack: 4, war: 3 };

/** How much a hard year takes off, fading over ten years. */
export function toll(facts: readonly Fact[], at: number): number {
  let lost = 0;
  for (const fact of facts) {
    const since = at - fact.year;
    if (since < 0 || since > 10) continue;
    lost += (BLOW[fact.tag] ?? 0) * (1 - since / 10);
  }
  return lost;
}

/** Expected years of life in a town at a given year: the age's base, less what plague, hunger and war took. */
export function expectancyAt(ctx: Pick<TownContext, "civAge" | "foundedYear" | "facts">, at: number, now: number): number {
  const span = Math.max(1, now - ctx.foundedYear);
  const progress = Math.max(0, Math.min(1, (at - ctx.foundedYear) / span));
  // The age grows toward the town's own, quickly at the end.
  const age = ctx.civAge * progress * progress;
  return Math.max(12, Math.round(baseExpectancy(age) - toll(ctx.facts, at)));
}

export const GRAIN_NAMES = ["rye", "wheat", "barley", "barley", "oats", "taro", "millet", "rice", "lentils", "barley", "millet", "maize", "maize", "potatoes", "rice", "barley", "barley", "maize"];

export const crop = (culture: number): string => row(GRAIN_NAMES, culture);

const KIN = ["uncle", "sister", "two cousins", "grandmother", "neighbor's whole family", "brother", "aunt", "closest friend"];
const KIN_A = ["an uncle", "a sister", "two cousins", "a grandmother", "a neighbor's whole family", "a brother", "an aunt", "a close friend"];

/** A relative, chosen by the seed: bare for "my ...", with an article for "lost ...". */
export function relative(...seed: number[]): { bare: string; some: string } {
  const i = hash(...seed) % KIN.length;
  return { bare: KIN[i]!, some: KIN_A[i]! };
}
