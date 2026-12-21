import { describe, expect, it } from "vitest";
import type { HistoryEvent } from "../src/contract";
import { CHAIN_MOST, causeChain } from "../src/ui/why";

const ev = (id: number, cause?: number) => ({ id, year: id * 10, type: 0, civs: [], region: 0, major: false, epoch: false, text: `e${id}`, importance: 10, cause }) as HistoryEvent;

describe("chains of causes (0820)", () => {
  it("follows causes back, nearest first, and stops at loops and the limit", () => {
    const all = new Map([1, 2, 3, 4].map((id) => [id, ev(id, id > 1 ? id - 1 : undefined)]));
    expect(causeChain(all.get(4)!, (id) => all.get(id)).map((e) => e.id)).toEqual([3, 2, 1]);
    const loop = new Map([ev(1, 2), ev(2, 1)].map((e) => [e.id, e]));
    expect(causeChain(loop.get(1)!, (id) => loop.get(id)).map((e) => e.id)).toEqual([2]);
    const long = new Map(Array.from({ length: 20 }, (_, i) => [i + 1, ev(i + 1, i > 0 ? i : undefined)]));
    expect(causeChain(long.get(20)!, (id) => long.get(id)).length).toBe(CHAIN_MOST);
  });
});
