import { describe, expect, it, test } from "vitest";
import type { HistoryEvent } from "../src/contract";
import { chronicleText, lineText } from "../src/ui/chronicle-export";
import { formatYear } from "../src/year";

const event = (id: number, year: number, type: number, text: string): HistoryEvent => ({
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
