import type { Civ } from "../contract";

/** Columns the list can sort by. */
export type SortKey = "name" | "people" | "age" | "founded" | "wealth";

export interface Sort {
  key: SortKey;
  /** Biggest first for numbers, A to Z for names. */
  down: boolean;
}

export const FIRST_SORT: Sort = { key: "people", down: true };

/** Pressing a column sorts by it; pressing it again turns the order round. */
export function pressColumn(sort: Sort, key: SortKey): Sort {
  if (sort.key === key) return { key, down: !sort.down };
  return { key, down: key !== "name" && key !== "founded" };
}

function value(civ: Civ, key: SortKey): number | string {
  switch (key) {
    case "name":
      return civ.name;
    case "people":
      return civ.population;
    case "age":
      return civ.age;
    case "founded":
      return civ.foundedYear;
    case "wealth":
      return civ.wealth;
  }
}

/** The realms to show, tribes left out, the fallen too unless `fallen`, in the chosen order. */
export function listRealms(civs: Iterable<Civ>, sort: Sort, fallen: boolean): Civ[] {
  const shown = [...civs].filter((civ) => civ.stage > 0 && (fallen || civ.endedYear === null));
  const sign = sort.down ? -1 : 1;
  return shown.sort((a, b) => {
    const [x, y] = [value(a, sort.key), value(b, sort.key)];
    const by = typeof x === "string" ? x.localeCompare(y as string) : x - (y as number);
    return sign * by || a.id - b.id;
  });
}
