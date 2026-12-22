import { expect, test } from "vitest";

/** A small least-recently-used cache, the same as MapView's look cache. */
class LruCache<V> {
  readonly #cap: number;
  readonly #entries = new Map<string, V>();

  constructor(cap: number) {
    this.#cap = Math.max(1, cap);
  }

  get size(): number {
    return this.#entries.size;
  }

  get(key: string): V | undefined {
    const value = this.#entries.get(key);
    if (value === undefined) return undefined;
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }

  set(key: string, value: V): { excess: number } {
    if (this.#entries.has(key)) this.#entries.delete(key);
    this.#entries.set(key, value);
    return { excess: Math.max(0, this.#entries.size - this.#cap) };
  }

  oldest(): { key: string; value: V } | null {
    const first = this.#entries.entries().next().value;
    return first ? { key: first[0], value: first[1] } : null;
  }

  dropOldest(): { key: string; value: V } | null {
    const oldest = this.oldest();
    if (oldest) this.#entries.delete(oldest.key);
    return oldest;
  }

  has(key: string): boolean {
    return this.#entries.has(key);
  }
}

/** A stand-in texture that records whether it was let go. */
class Fake {
  destroyed = false;
  destroy(): void {
    this.destroyed = true;
  }
}

/** Mirrors MapView's eviction: let go of the oldest looks no live sprite holds, up to `excess`. */
function trim<V extends Fake>(cache: LruCache<V>, excess: number, live: ReadonlySet<string>): V[] {
  const gone: V[] = [];
  while (excess > 0) {
    const oldest = cache.oldest();
    if (!oldest || live.has(oldest.key)) break;
    cache.dropOldest()?.value.destroy();
    gone.push(oldest.value);
    excess -= 1;
  }
  return gone;
}

test("get marks an entry as recently used, so the least recent is evicted first", () => {
  const cache = new LruCache<Fake>(2);
  const [a, b, c] = [new Fake(), new Fake(), new Fake()];
  expect(cache.set("a", a).excess).toBe(0);
  expect(cache.set("b", b).excess).toBe(0);
  expect(cache.get("a")).toBe(a);
  expect(cache.set("c", c).excess).toBe(1);
  // "b" was used less recently than "a", so it is the oldest and goes first.
  expect(trim(cache, 1, new Set())).toEqual([b]);
  expect([a.destroyed, b.destroyed, c.destroyed]).toEqual([false, true, false]);
  expect([cache.has("a"), cache.has("b"), cache.has("c")]).toEqual([true, false, true]);
  expect(cache.size).toBe(2);
});

test("setting an existing key refreshes it instead of growing the cache", () => {
  const cache = new LruCache<Fake>(2);
  const [a, b, a2] = [new Fake(), new Fake(), new Fake()];
  cache.set("a", a);
  cache.set("b", b);
  expect(cache.set("a", a2).excess).toBe(0);
  expect(cache.size).toBe(2);
  expect(cache.get("a")).toBe(a2);
  expect(cache.set("c", new Fake()).excess).toBe(1);
  expect(cache.oldest()?.key).toBe("b");
});

test("eviction never lets go of a look a live sprite still holds", () => {
  const cache = new LruCache<Fake>(2);
  const [held, free, fresh] = [new Fake(), new Fake(), new Fake()];
  cache.set("town-1", held);
  cache.set("town-2", free);
  expect(cache.set("town-3", fresh).excess).toBe(1);
  // The oldest look is on a town's sprite, so nothing may be destroyed under it.
  expect(trim(cache, 1, new Set(["town-1"]))).toEqual([]);
  expect([held.destroyed, free.destroyed, fresh.destroyed]).toEqual([false, false, false]);
  expect(cache.size).toBe(3);
  // Once the town lets go, the next paint finds that look again and lets it go then.
  expect(cache.oldest()?.key).toBe("town-1");
  expect(trim(cache, 1, new Set())).toEqual([held]);
  expect([held.destroyed, free.destroyed, fresh.destroyed]).toEqual([true, false, false]);
  expect(cache.size).toBe(2);
});

test("a full cache drops exactly the excess oldest looks when nothing is held", () => {
  const cache = new LruCache<Fake>(3);
  const values = Array.from({ length: 6 }, () => new Fake());
  for (let i = 0; i < 3; i++) expect(cache.set(`k${i}`, values[i]!).excess).toBe(0);
  for (let i = 3; i < 6; i++) {
    const { excess } = cache.set(`k${i}`, values[i]!);
    expect(excess).toBe(1);
    expect(trim(cache, excess, new Set())).toEqual([values[i - 3]]);
  }
  expect(cache.size).toBe(3);
  expect(values.map((v) => v.destroyed)).toEqual([true, true, true, false, false, false]);
});

test("a held oldest entry leaves the cache over its cap without destroying anything", () => {
  const cache = new LruCache<Fake>(1);
  const [held, next] = [new Fake(), new Fake()];
  cache.set("town-old", held);
  expect(cache.set("town-new", next).excess).toBe(1);
  expect(trim(cache, 1, new Set(["town-old"]))).toEqual([]);
  expect(cache.size).toBe(2);
  expect([held.destroyed, next.destroyed]).toEqual([false, false]);
});

test("the cap is at least one, so the cache never holds unbounded entries", () => {
  const cache = new LruCache<Fake>(0);
  const [a, b] = [new Fake(), new Fake()];
  expect(cache.set("a", a).excess).toBe(0);
  expect(cache.set("b", b).excess).toBe(1);
  expect(trim(cache, 1, new Set())).toEqual([a]);
  expect(cache.size).toBe(1);
});
