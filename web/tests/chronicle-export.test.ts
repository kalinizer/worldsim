import { describe, expect, it, test } from "vitest";
import type { Civ, HistoryEvent } from "../src/contract";
import {
  chronicleFile,
  chronicleMarkdownFile,
  chronicleText,
  chronicleTextFile,
  exportBlob,
  lineText,
  type BookDetails,
} from "../src/ui/chronicle-export";
import { formatYear } from "../src/year";

const event = (id: number, year: number, type: number, text: string, more: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id,
  year,
  type,
  civs: [1],
  region: 7,
  major: true,
  epoch: false,
  importance: 40,
  text,
  cause: 0,
  why: "",
  ...more,
});

const civ = (id: number, name: string): Civ => ({
  id, name, stage: 2, age: 1, color: 1, emblem: 0, capital: 0, population: 1000, foundedYear: 0, endedYear: null,
  government: 0, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0, overlord: 0, wealth: 1, golden: false,
});

const details = (events: HistoryEvent[], over: Partial<BookDetails> = {}): BookDetails => ({
  info: { name: "Test World", seed: 42 },
  store: { year: 1200, events, civs: new Map([[1, civ(1, "Vaelor")]]) },
  ...over,
});

describe("the chronicle as text", () => {
  it("writes one plain line per event, oldest first", () => {
    const text = chronicleText([
      event(1, -2999, 1, "The clans around *Simathaya* swore loyalty."),
      event(2, 1200, 9, "A law in *Nakhoralay* forbade the hiring of children."),
    ]);
    const lines = text.trimEnd().split("\n");
    expect(lines[0]).toBe("Chronicle");
    expect(lines[1]).toBe("3,000 BCE\tFounding\tThe clans around Simathaya swore loyalty.");
    expect(lines[2]).toBe("1,200 CE\tPolitics\tA law in Nakhoralay forbade the hiring of children.");
  });

  it("handles an empty log and an unknown type", () => {
    expect(chronicleText([])).toBe("Chronicle\n");
    expect(chronicleText([event(1, 0, 99, "Something happened.")])).toContain("1 BCE\tEvent\tSomething happened.");
  });

  it("never exports markup", () => {
    expect(chronicleText([event(1, 0, 0, "*A* and *B* fought.")])).not.toMatch(/[<>*]/);
  });
});

test("one line copies with its year, plain text and reason", () => {
  expect(lineText({ year: -250, text: "*Kesh* took *Ura*.", why: "a lost war" })).toBe(`${formatYear(-250)}: Kesh took Ura. (a lost war)`);
  expect(lineText({ year: 1200, text: "A comet was seen." })).toBe(`${formatYear(1200)}: A comet was seen.`);
});

describe("the chronicle as a file", () => {
  it("keeps the plain-text export under its old name and type", () => {
    const file = chronicleTextFile([event(1, -2999, 1, "The clans swore loyalty.")]);
    expect(file.name).toBe("chronicle.txt");
    expect(file.type).toBe("text/plain;charset=utf-8");
    expect(file.text).toBe("Chronicle\n3,000 BCE\tFounding\tThe clans swore loyalty.\n");
  });

  it("writes the Markdown book with the world's name and seed in the file name", () => {
    const file = chronicleMarkdownFile(details([
      event(2, 1200, 9, "A law in *Nakhoralay* forbade the hiring of children."),
      event(1, -2999, 1, "The clans around *Simathaya* swore loyalty."),
    ]));
    expect(file.name).toBe("test-world-42-chronicle.md");
    expect(file.type).toBe("text/markdown;charset=utf-8");
    expect(file.text).toContain("# Test World: A Chronicle");
    expect(file.text).toContain("_Seed 42 · 3,000 BCE to 1,200 CE · 2 entries_");
    expect(file.text).toContain("## 30th century BCE");
    expect(file.text).toContain("**1,200 CE** · Politics — A law in Nakhoralay forbade the hiring of children.");
    expect(file.text.endsWith("_Here ends the chronicle._\n")).toBe(true);
  });

  it("picks the file by format, so the menu and the content cannot disagree", () => {
    const world = details([]);
    expect(chronicleFile("text", world)).toEqual(chronicleTextFile([]));
    expect(chronicleFile("markdown", world)).toEqual(chronicleMarkdownFile(world));
  });

  it("handles a world with no name, a fresh world and an empty chronicle", () => {
    const file = chronicleMarkdownFile({
      info: { name: "  ", seed: 7 },
      store: { year: -20, events: [], civs: new Map() },
    });
    expect(file.name).toBe("world-7-chronicle.md");
    expect(file.text).toContain("# A World: A Chronicle");
    expect(file.text).toContain("_Seed 7 · Up to 21 BCE · 0 entries_");
    expect(file.text).toContain("Nothing was written down.");
  });

  it("wraps the file in a Blob with its own name's content and type", () => {
    const file = chronicleFile("markdown", details([event(1, 100, 0, "*A* and *B* fought.")]));
    const blob = exportBlob(file);
    expect(blob.type).toBe("text/markdown;charset=utf-8");
    expect(blob.size).toBeGreaterThan(0);
  });

  it("never exports raw markup in the Markdown book", () => {
    const file = chronicleMarkdownFile(details([event(1, 100, 0, "*Evil* <script>alert(1)</script> [x](https://y)")]));
    expect(file.text).not.toContain("<script>");
    expect(file.text).not.toContain("*Evil*");
    expect(file.text).not.toContain("[x](https://y)");
    expect(file.text).toContain("&lt;script&gt;");
  });
});
