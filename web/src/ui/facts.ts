import type { Bloc, Civ } from "../contract";
import type { Store } from "../store";

/** 1st, 2nd, 3rd, 4th, 11th, 22nd. */
export function ordinal(n: number): string {
  const tail = n % 100;
  const suffix = tail >= 11 && tail <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${n % 10 > 3 ? "th" : suffix}`;
}

/** Living realms that answer to this civ. */
export function subjectsOf(store: Store, civ: Civ): Civ[] {
  return store.realms().filter((one) => one.overlord === civ.id && one.id !== civ.id);
}

/** Blocs the civ belongs to that have not ended. */
export function blocsOf(store: Store, civ: Civ): Bloc[] {
  return [...store.blocs.values()].filter((bloc) => bloc.endedYear === null && bloc.members.includes(civ.id));
}

/** Wealth per head and the place among the living realms, or null while it says nothing. */
export function wealthOf(store: Store, civ: Civ): { value: number; rank: number; of: number } | null {
  if (civ.endedYear !== null || civ.stage === 0 || !(civ.wealth > 1)) return null;
  const realms = store.realms();
  const rank = 1 + realms.filter((one) => one.wealth > civ.wealth || (one.wealth === civ.wealth && one.id < civ.id)).length;
  return { value: civ.wealth, rank, of: realms.length };
}

/** Wealth as a short number: 7.4, 38 or 1,200. */
export function formatWealth(value: number): string {
  return value < 10 ? value.toFixed(1) : Math.round(value).toLocaleString("en-US");
}

/** How long a realm lived: its years as text, and how to say it. Living realms say how old they are. */
export function lifespan(civ: { foundedYear: number; endedYear: number | null }, now: number): { from: number; to: number | null; years: number } {
  const years = Math.max(0, (civ.endedYear ?? now) - civ.foundedYear);
  return { from: civ.foundedYear, to: civ.endedYear, years };
}
