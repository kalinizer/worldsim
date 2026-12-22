// 0949, 0950: the pages opened one after another (realms, towns, people, places), with back and
// forward like a browser and a short trail of where the watcher came from.

export type PageKind = "civ" | "city" | "person" | "region";

export interface Page {
  readonly kind: PageKind;
  readonly id: number;
}

/** At most this many pages are remembered. */
export const MOST_PAGES = 50;

export class PageHistory {
  #pages: Page[] = [];
  #at = -1;

  /** A page was opened by a click or a link. Pages ahead of the current one are forgotten. */
  visit(page: Page): void {
    const now = this.#pages[this.#at];
    if (now && now.kind === page.kind && now.id === page.id) return;
    this.#pages = [...this.#pages.slice(0, this.#at + 1), page].slice(-MOST_PAGES);
    this.#at = this.#pages.length - 1;
  }

  back(): Page | null {
    if (this.#at <= 0) return null;
    this.#at -= 1;
    return this.#pages[this.#at]!;
  }

  forward(): Page | null {
    if (this.#at >= this.#pages.length - 1) return null;
    this.#at += 1;
    return this.#pages[this.#at]!;
  }

  get canBack(): boolean {
    return this.#at > 0;
  }

  get canForward(): boolean {
    return this.#at < this.#pages.length - 1;
  }

  /** The current page and up to `count - 1` before it, oldest first. */
  trail(count: number): Page[] {
    return this.#pages.slice(Math.max(0, this.#at - count + 1), this.#at + 1);
  }

  /** Goes straight to a page of the trail, as if pressing back until it shows. */
  jump(index: number): Page | null {
    if (index < 0 || index >= this.#pages.length) return null;
    this.#at = index;
    return this.#pages[index]!;
  }

  /** Index in the whole history of the first page of `trail(count)`. */
  trailStart(count: number): number {
    return Math.max(0, this.#at - count + 1);
  }
}
