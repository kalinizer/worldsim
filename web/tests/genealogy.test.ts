import { expect, test } from "vitest";
import type { Person } from "../src/contract";
import { genealogyText, houseText, housesOf } from "../src/features/genealogy";
import { formatYear } from "../src/year";

const person = (id: number, name: string, house: string, bornYear: number, parent = 0, diedYear: number | null = null, note = "") =>
  ({ id, name, house, bornYear, parent, diedYear, note }) as Person;

const people = [
  person(1, "Kesh", "Ura", 100, 0, 150, "who built the walls"),
  person(2, "Bel", "Ura", 130, 1, 190),
  person(3, "Ana", "Ura", 160, 2),
  person(4, "Tor", "Ka", 50),
  person(5, "Lone", "", 10),
];

test("houses come oldest first, and each tree puts children under parents", () => {
  expect(housesOf(people)).toEqual(["Ka", "Ura"]);
  expect(houseText(people, "Ura")).toBe(
    [
      "House of Ura",
      `  Kesh (${formatYear(100)} to ${formatYear(150)}), who built the walls`,
      `    Bel (${formatYear(130)} to ${formatYear(190)})`,
      `      Ana (${formatYear(160)} to now)`,
      "",
    ].join("\n"),
  );
  expect(genealogyText(people).startsWith("House of Ka\n")).toBe(true);
});
