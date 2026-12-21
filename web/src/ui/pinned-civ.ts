import type { Civ } from "../contract";
import { AGES, STAGES, formatPeople } from "./text";

/** 0965: the few facts the pinned card keeps showing while another realm is open. */
export function pinnedLines(civ: Pick<Civ, "name" | "stage" | "age" | "population" | "endedYear" | "golden">, year: number): { title: string; facts: string } {
  if (civ.endedYear !== null && civ.endedYear <= year) return { title: civ.name, facts: "Gone" };
  const parts = [formatPeople(civ.population), AGES[civ.age] ?? "", civ.golden ? "golden age" : ""].filter((p) => p !== "");
  return { title: `${civ.name}, ${(STAGES[civ.stage] ?? "realm").toLowerCase()}`, facts: parts.join(" · ") };
}
