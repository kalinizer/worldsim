import { expect, test } from "vitest";
import { GLOSSARY, PAGE_KEYS, allKeys, nextMode, toolKey } from "../src/ui/shortcuts";

test("map modes cycle both ways and wrap round", () => {
  const modes = ["political", "terrain", "religion"];
  expect(nextMode(modes, "political", 1)).toBe("terrain");
  expect(nextMode(modes, "religion", 1)).toBe("political");
  expect(nextMode(modes, "political", -1)).toBe("religion");
  expect(nextMode(modes, "unknown", 1)).toBe("political");
  expect(nextMode([], "political", 1)).toBeUndefined();
});

test("tool buttons give their key, and each key is listed once", () => {
  expect(toolKey("Graphs (g)")).toEqual(["G", "Graphs"]);
  expect(toolKey("Recenter")).toBeNull();
  const rows = allKeys(["Graphs (g)", "Timeline (t)", "Again (g)", "Hidden (u)"]);
  expect(rows.slice(PAGE_KEYS.length)).toEqual([
    ["G", "Graphs"],
    ["T", "Timeline"],
  ]);
  const keys = rows.map(([key]) => key);
  expect(new Set(keys).size).toBe(keys.length);
});

test("the glossary is alphabetical, each word once, each meaning a whole sentence", () => {
  const words = GLOSSARY.map(([word]) => word);
  expect([...words].sort((a, b) => a.localeCompare(b))).toEqual(words);
  expect(new Set(words).size).toBe(words.length);
  for (const [, meaning] of GLOSSARY) expect(meaning).toMatch(/^[A-Z].*\.$/);
});
