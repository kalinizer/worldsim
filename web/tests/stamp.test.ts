import { expect, test } from "vitest";
import { stampText } from "../src/features/stamp";

test("a saved picture is stamped with its world, year, seeds and version", () => {
  expect(stampText("Aranor", 1205, "Seed 42, history 7", 7)).toBe("Aranor · 1,205 CE · Seed 42, history 7 · World history sim, contract 7");
});
