import { describe, expect, it } from "vitest";
import { readSaveFile, saveFileName, saveFileText, toCode } from "../src/god-saves";

describe("saves as files (1169, 1170)", () => {
  const save = { seed: 42, year: 512, acts: [{ year: -2990, kind: 0, target: 0, choice: 0 }, { year: 10, kind: 1, target: 3, choice: 0 }], world: "Seed 42", god: "Ora the Bright" };

  it("writes a file that reads back as the same game", () => {
    const text = saveFileText(save);
    const read = readSaveFile(text);
    expect(read?.seed).toBe(42);
    expect(read?.year).toBe(512);
    expect(read?.acts).toEqual(save.acts);
    expect(read?.god).toBe("Ora the Bright");
    expect(saveFileName(save)).toBe("worldsim-ora-the-bright-512.json");
  });

  it("also takes a bare game code, and refuses anything else", () => {
    expect(readSaveFile(toCode(save))?.seed).toBe(42);
    expect(readSaveFile("hello")).toBeNull();
    expect(readSaveFile(JSON.stringify({ kind: "other", code: toCode(save) }))).toBeNull();
    expect(readSaveFile(JSON.stringify({ kind: "worldsim-save", code: "G1-x" }))).toBeNull();
  });
});

describe("autosave (1159)", () => {
  it("is due every fifty years", async () => {
    const { autosaveDue, AUTOSAVE_YEARS } = await import("../src/god-saves");
    expect(AUTOSAVE_YEARS).toBe(50);
    expect(autosaveDue(100, 149)).toBe(false);
    expect(autosaveDue(100, 150)).toBe(true);
  });
});
