import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ToWorker } from "../src/contract";
import { GodLink, GOD_TIMEOUT_MS } from "../src/god-link";
import { idSource, REQUEST_TIMEOUT_MS, Requests } from "../src/requests";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function link(sent: ToWorker[], timeout?: number): GodLink {
  return new GodLink({ domains: [], gifts: [], flaws: [] } as never, 42, (message) => sent.push(message), timeout);
}

test("a god question settles with the answer that carries its id", async () => {
  const sent: ToWorker[] = [];
  const god = link(sent);
  const outcome = god.act({ kind: 0, target: 1, choice: 0 });
  expect(sent[0]).toMatchObject({ kind: "act", requestId: 1 });
  god.receive({ kind: "acted", requestId: 1, outcome: { done: true, text: "Done." }, acts: [] } as never);
  expect(await outcome).toMatchObject({ done: true });
  // An answer nobody waits for is simply ignored.
  expect(god.receive({ kind: "quote", requestId: 99, quote: {} } as never)).toBe(true);
});

test("a god question the core never answers rejects after the timeout", async () => {
  const sent: ToWorker[] = [];
  const god = link(sent);
  const quote = god.quote({ kind: 0, target: 1, choice: 0 });
  let settled = false;
  void quote.then(
    () => (settled = true),
    () => (settled = true),
  );
  await vi.advanceTimersByTimeAsync(GOD_TIMEOUT_MS - 1);
  expect(settled).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(settled).toBe(true);
  await expect(quote).rejects.toThrow(/did not answer/);
  // The expired entry is gone, so a late answer cannot resolve anything.
  expect(god.receive({ kind: "quote", requestId: 1, quote: { cost: 5 } } as never)).toBe(true);
  void god.whatIf(0);
  god.receive({ kind: "whatIf", requestId: 2, here: null, there: null } as never);
  await vi.advanceTimersByTimeAsync(GOD_TIMEOUT_MS * 2);
});

test("a god question rejects when the worker fails, and late answers are ignored", async () => {
  const sent: ToWorker[] = [];
  const god = link(sent);
  const act = god.act({ kind: 0, target: 1, choice: 0 });
  const quote = god.quote({ kind: 0, target: 1, choice: 0 });
  god.skipping = true;
  const rejection = expect(act).rejects.toThrow("The worker stopped.");
  god.fail("The worker stopped.");
  await rejection;
  await expect(quote).rejects.toThrow("The worker stopped.");
  expect(god.skipping).toBe(false);
  // The pending entries were cleared, so a late answer is ignored and nothing hangs.
  god.receive({ kind: "acted", requestId: 1, outcome: { done: true, text: "" }, acts: [] } as never);
  await vi.advanceTimersByTimeAsync(GOD_TIMEOUT_MS * 2);
});

test("detail requests answer by id and reject on timeout or worker failure", async () => {
  const sent: { requestId: number; payload: number }[] = [];
  const requests = new Requests<{ name: string }>((requestId, payload) => sent.push({ requestId, payload }), idSource(1_000_000_000));
  const first = requests.ask(7);
  expect(sent[0]).toEqual({ requestId: 1_000_000_001, payload: 7 });
  expect(requests.answer(1_000_000_001, { name: "Ana" })).toBe(true);
  expect(await first).toEqual({ name: "Ana" });
  expect(requests.answer(1_000_000_001, { name: "Again" })).toBe(false);

  const slow = requests.ask(8);
  let slowSettled = false;
  void slow.then(
    () => (slowSettled = true),
    () => (slowSettled = true),
  );
  await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
  expect(slowSettled).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(slowSettled).toBe(true);
  await expect(slow).rejects.toThrow(/did not answer/);

  const failed = requests.ask(9);
  requests.fail("worker gone");
  await expect(failed).rejects.toThrow("worker gone");
  // The failed entries are gone too: a late answer finds nobody waiting.
  expect(requests.answer(1_000_000_003, { name: "Late" })).toBe(false);
  await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS * 2);
});

test("a shared id source keeps civ and city requests apart", async () => {
  const ids = idSource(1_000_000_000);
  const civs = new Requests<string>(() => {}, ids);
  const cities = new Requests<string>(() => {}, ids);
  const civ = civs.ask(1);
  const city = cities.ask(2);
  expect(ids()).toBe(1_000_000_003);
  expect(cities.answer(1_000_000_001, "civ")).toBe(false);
  expect(civs.answer(1_000_000_001, "civ")).toBe(true);
  expect(cities.answer(1_000_000_002, "city")).toBe(true);
  expect(await civ).toBe("civ");
  expect(await city).toBe("city");
});
