import { describe, expect, it, test } from "vitest";
import { fromCode, toCode } from "../src/god-saves";
import { cleanSettings, readSettings, settingsFromToken, settingsSearch, settingsToken } from "../src/settings";

describe("world settings", () => {
  it("reads them from the address and drops what is out of range or plain", () => {
    expect(readSettings("?seed=4&land=0.4&continents=2&temperature=-0.5&age=0.5")).toEqual({ land: 0.4, continents: 2, temperature: -0.5 });
    expect(readSettings("?land=9&continents=40&rain=abc&age=-3")).toEqual({ land: 0.6, continents: 8, age: 0 });
    expect(readSettings("?seed=7")).toEqual({});
  });

  it("writes an address that reads back the same", () => {
    const settings = { land: 0.25, continents: 5, temperature: 0.35, rain: -1, age: 0.9 };
    expect(readSettings(`?seed=1${settingsSearch(settings)}`)).toEqual(settings);
    expect(settingsSearch({})).toBe("");
  });

  it("keeps settings in a game code, and old codes without them still load", () => {
    const acts = [{ year: -2500, kind: 0, target: 3, choice: 1 }];
    const settings = cleanSettings({ land: 0.42, continents: 3, temperature: -0.4, rain: 0.2 });
    const code = toCode({ seed: 77, year: -2400, acts, settings });
    expect(fromCode(code)).toEqual({ seed: 77, year: -2400, acts, settings });
    expect(settingsFromToken(settingsToken(settings)!)).toEqual(settings);

    const plain = toCode({ seed: 77, year: -2400, acts });
    expect(plain.split("-")).toHaveLength(4);
    expect(fromCode(plain)?.settings).toBeUndefined();
    // A code from contract 4, which had no settings.
    expect(fromCode(plain.replace(/^G\d+/, "G4"))).toEqual({ seed: 77, year: -2400, acts });
    expect(fromCode(plain.replace(/^G\d+/, "G3"))).toBeNull();
    expect(fromCode(`${code}`.replace("w.", "w.x"))).toBeNull();
  });
});

test("a history seed apart from the map seed travels in the address and the code (1114)", () => {
  expect(readSettings("?seed=4&history=77")).toEqual({ history: 77 });
  expect(readSettings("?history=-3")).toEqual({});
  expect(readSettings("?history=1.5")).toEqual({});
  expect(settingsSearch({ land: 0.4, history: 9 })).toBe("&land=0.4&history=9");
  const token = settingsToken({ history: 4_000_000_000 })!;
  expect(token).toBe(`w......${(4_000_000_000).toString(36)}`);
  expect(settingsFromToken(token)).toEqual({ history: 4_000_000_000 });
  expect(settingsFromToken("w.400.2.50..70")).toEqual(settingsFromToken("w.400.2.50..70"));
  expect(settingsFromToken("w.400.2.50..70.zz-")).toBeNull();
});
