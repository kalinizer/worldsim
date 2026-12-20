import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Civ, Stat } from "../src/contract";
import { civsCsv, csvField, csvTable, statsCsv } from "../src/features/stats-csv";

const stat = (year: number, extra: Partial<Stat> = {}): Stat => ({
  year,
  population: 100,
  civs: 2,
  settlements: 3,
  wars: 0,
  richest: 4,
  poorest: 1,
  temperature: 0.5,
  furthestAge: 1,
  laggingAge: 1,
  plagueDead: 0,
  ...extra,
});

const civ = (id: number, extra: Partial<Civ> = {}): Civ => ({
  id,
  name: `Civ ${id}`,
  stage: 1,
  age: 20,
  color: 3,
  emblem: 2,
  capital: 10,
  population: 50,
  foundedYear: 0,
  endedYear: null,
  government: 1,
  flag: 0,
  ruler: 7,
  faith: 0,
  folk: 0,
  path: 0,
  overlord: 0,
  wealth: 1,
  golden: false,
  ...extra,
});

describe("CSV fields and tables", () => {
  it("quotes commas, quotes, and line breaks, and doubles quotes", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("a,b")).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("one\ntwo")).toBe('"one\ntwo"');
    expect(csvField("one\r\ntwo")).toBe('"one\r\ntwo"');
    expect(csvField(42)).toBe("42");
    expect(csvField(-2999)).toBe("-2999");
    expect(csvField(true)).toBe("true");
    expect(csvField(null)).toBe("");
    expect(csvField(undefined)).toBe("");
  });

  it("writes a header and rows with CRLF and a final newline", () => {
    expect(csvTable(["a", "b"], [[1, "x,y"], [null, "z"]])).toBe('a,b\r\n1,"x,y"\r\n,z\r\n');
    expect(csvTable(["a"], [])).toBe("a\r\n");
  });
});

describe("statistics export", () => {
  it("exports every stat field in contract order, oldest row first", () => {
    const csv = statsCsv([stat(-2990), stat(-2980, { population: 250, wars: 1, temperature: -1.5 })]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("year,population,civs,settlements,wars,richest,poorest,temperature,furthestAge,laggingAge,plagueDead");
    expect(lines[1]).toBe("-2990,100,2,3,0,4,1,0.5,1,1,0");
    expect(lines[2]).toBe("-2980,250,2,3,1,4,1,-1.5,1,1,0");
    expect(lines[3]).toBe("");
  });

  it("exports only the header when there are no readings yet", () => {
    expect(statsCsv([])).toBe("year,population,civs,settlements,wars,richest,poorest,temperature,furthestAge,laggingAge,plagueDead\r\n");
  });
});

describe("civ export", () => {
  it("exports every civ field, living and dead, ordered by id", () => {
    const csv = civsCsv([
      civ(2, { name: "Later", endedYear: 300, golden: true }),
      civ(1, { name: "Earlier" }),
    ]);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(
      "id,name,stage,age,color,emblem,capital,population,foundedYear,endedYear,government,flag,ruler,faith,folk,path,overlord,wealth,golden",
    );
    expect(lines[1]).toBe("1,Earlier,1,20,3,2,10,50,0,,1,0,7,0,0,0,0,1,false");
    expect(lines[2]).toBe("2,Later,1,20,3,2,10,50,0,300,1,0,7,0,0,0,0,1,true");
    expect(lines[3]).toBe("");
  });

  it("accepts the store map and escapes names that need quoting", () => {
    const map = new Map<number, Civ>([
      [5, civ(5, { name: 'House "Oak", of\nAsh' })],
      [4, civ(4, { name: "Plain" })],
    ]);
    const lines = civsCsv(map).split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe("4,Plain,1,20,3,2,10,50,0,,1,0,7,0,0,0,0,1,false");
    expect(lines[2]).toBe('5,"House ""Oak"", of\nAsh",1,20,3,2,10,50,0,,1,0,7,0,0,0,0,1,false');
  });

  it("exports only the header when no civ exists", () => {
    expect(civsCsv(new Map())).toBe(
      "id,name,stage,age,color,emblem,capital,population,foundedYear,endedYear,government,flag,ruler,faith,folk,path,overlord,wealth,golden\r\n",
    );
  });
});

describe("purity", () => {
  it("does not use clocks or randomness", () => {
    const source = readFileSync("src/features/stats-csv.ts", "utf8");
    expect(source).not.toMatch(/\b(?:Math\.random|Date\.now|new Date|performance\.now)\b/);
  });
});
