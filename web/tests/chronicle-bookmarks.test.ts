import { expect, test } from "vitest";
import { Bookmarks } from "../src/ui/chronicle-bookmarks";

function memory(): Pick<Storage, "getItem" | "setItem"> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

test("bookmarks are kept per world and survive a reload", () => {
  const storage = memory();
  const marks = new Bookmarks("42-7", storage);
  expect(marks.toggle(5)).toBe(true);
  expect(marks.toggle(3)).toBe(true);
  expect(marks.toggle(5)).toBe(false);
  expect(storage.data.get("chronicle-bookmarks:42-7")).toBe("[3]");
  expect(new Bookmarks("42-7", storage).has(3)).toBe(true);
  expect(new Bookmarks("42-8", storage).has(3)).toBe(false);
});

test("broken stored bookmarks are ignored", () => {
  const storage = memory();
  storage.data.set("chronicle-bookmarks:x", "{oops");
  expect(new Bookmarks("x", storage).ids.size).toBe(0);
  storage.data.set("chronicle-bookmarks:y", JSON.stringify([1, "two", 3.5, 4]));
  expect([...new Bookmarks("y", storage).ids]).toEqual([1, 4]);
});
