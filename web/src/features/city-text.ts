import type { CityDetail, Civ, Settlement } from "../contract";
import { formatYear } from "../year";

/** "once *Oldname*, then *Othername*" or null when the town never had another name. */
export function formerNamesText(names: readonly string[]): string | null {
  if (names.length === 0) return null;
  return names.map((name, index) => `${index === 0 ? "once" : "then"} *${name}*`).join(", ");
}

export interface Holding {
  civ: number;
  from: number;
  /** null while still held. */
  to: number | null;
}

/** Everyone who held the town, oldest first, with the years they held it. */
export function holdings(detail: Pick<CityDetail, "owners">, settlement: Pick<Settlement, "foundedYear" | "endedYear">): Holding[] {
  const owners = detail.owners;
  return owners.map((owner, index) => ({
    civ: owner.civ,
    from: index === 0 ? Math.min(owner.sinceYear, settlement.foundedYear) : owner.sinceYear,
    to: owners[index + 1]?.sinceYear ?? settlement.endedYear,
  }));
}

export function yearsText(holding: Holding): string {
  return holding.to === null ? `${formatYear(holding.from)} to now` : `${formatYear(holding.from)} to ${formatYear(holding.to)}`;
}

export function foundedText(settlement: Pick<Settlement, "foundedYear" | "endedYear">): string {
  const founded = `Founded in ${formatYear(settlement.foundedYear)}`;
  return settlement.endedYear === null ? founded : `${founded}. Abandoned in ${formatYear(settlement.endedYear)}`;
}

export function abandonedText(settlement: Pick<Settlement, "endedYear">): string | null {
  return settlement.endedYear === null ? null : `Abandoned in ${formatYear(settlement.endedYear)}`;
}

/** The age to draw: the owner's, or the last owner's for a town that ended. */
export function drawnAge(civ: Pick<Civ, "age"> | undefined): number {
  return Math.max(0, Math.min(7, civ?.age ?? 0));
}

/** The picture is redrawn when this changes. */
export function lookKey(settlement: Settlement, age: number, owners: number): string {
  const step = Math.floor(Math.log2(settlement.population + 1) * 3);
  return `${settlement.size}|${age}|${settlement.civ}|${step}|${settlement.endedYear !== null}|${owners}`;
}
