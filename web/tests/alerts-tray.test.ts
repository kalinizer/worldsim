import { expect, test } from "vitest";
import type { HistoryEvent } from "../src/contract";
import { badgeText, Tray, TRAY_SIZE } from "../src/features/alerts-tray";

const event = (id: number) => ({ id, year: id, type: 0, civs: [], region: 1, major: true, epoch: false, text: `e${id}`, importance: 70 }) as HistoryEvent;

test("the tray keeps the newest alerts and counts the unread ones", () => {
  const tray = new Tray();
  tray.add(event(1));
  tray.add(event(2));
  tray.add(event(2));
  expect(tray.items.map((e) => e.id)).toEqual([2, 1]);
  expect(tray.unread).toBe(2);
  tray.read();
  expect(tray.unread).toBe(0);
  for (let id = 3; id < 3 + TRAY_SIZE; id++) tray.add(event(id));
  expect(tray.items).toHaveLength(TRAY_SIZE);
  expect(tray.items[0]!.id).toBe(2 + TRAY_SIZE);
  expect(tray.unread).toBe(TRAY_SIZE);
});

test("the badge shows the count up to nine", () => {
  expect([0, 1, 9, 10, 30].map(badgeText)).toEqual(["", "1", "9", "9+", "9+"]);
});
