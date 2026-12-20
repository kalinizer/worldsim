import type { HistoryEvent } from "../contract";

/** How many alerts the tray keeps, newest first. */
export const TRAY_SIZE = 30;

/** 0910: the alerts so far, with how many came since the tray was last opened. */
export class Tray {
  #items: HistoryEvent[] = [];
  #unread = 0;

  get items(): readonly HistoryEvent[] {
    return this.#items;
  }

  get unread(): number {
    return this.#unread;
  }

  add(event: HistoryEvent): void {
    if (this.#items.some((one) => one.id === event.id)) return;
    this.#items.unshift(event);
    if (this.#items.length > TRAY_SIZE) this.#items.length = TRAY_SIZE;
    this.#unread = Math.min(this.#unread + 1, TRAY_SIZE);
  }

  read(): void {
    this.#unread = 0;
  }
}

/** The badge text: nothing at 0, "9+" past nine. */
export const badgeText = (unread: number): string => (unread <= 0 ? "" : unread > 9 ? "9+" : String(unread));
