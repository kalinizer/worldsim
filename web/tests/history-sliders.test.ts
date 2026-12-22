import { describe, expect, it } from "vitest";
import { cleanSettings, readSettings, settingsFromToken, settingsSearch, settingsToken } from "../src/settings";
import { randomSettings } from "../src/ui/world-settings";

describe("sliders for disasters, plagues and discovery (1090, 1091, 1093)", () => {
  it("keeps only moved sliders, in range", () => {
    expect(cleanSettings({ disasters: 1, plagues: 9, discovery: 0.1 })).toEqual({ plagues: 3, discovery: 0.5 });
    expect(readSettings("?disasters=2&discovery=1.5")).toEqual({ disasters: 2, discovery: 1.5 });
    expect(settingsSearch({ plagues: 0.5 })).toBe("&plagues=0.5");
  });
  it("travels in game codes, old codes still read", () => {
    const tuned = { land: 0.4, disasters: 2.5, discovery: 0.7 };
    expect(settingsFromToken(settingsToken(tuned)!)).toEqual(tuned);
    const tribes = { tribes: 12 };
    expect(settingsFromToken(settingsToken(tribes)!)).toEqual(tribes);
    const both = { history: 77, plagues: 0.25 };
    expect(settingsFromToken(settingsToken(both)!)).toEqual(both);
    expect(settingsToken({ land: 0.4 })!.split(".").length).toBe(6);
    expect(settingsFromToken("w.400....")).toEqual({ land: 0.4 });
  });
  it("random settings stay inside the new ranges", () => {
    const s = randomSettings(() => 0.999);
    expect(s.disasters).toBe(3);
    expect(s.discovery).toBe(2);
  });
});
