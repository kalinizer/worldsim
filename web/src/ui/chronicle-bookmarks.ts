/** 0863: events marked in the history log, kept per world in this browser. */
export class Bookmarks {
  readonly #key: string;
  readonly #storage: Pick<Storage, "getItem" | "setItem"> | null;
  readonly ids: Set<number>;

  constructor(world: string, storage: Pick<Storage, "getItem" | "setItem"> | null = safeStorage()) {
    this.#key = `chronicle-bookmarks:${world}`;
    this.#storage = storage;
    this.ids = new Set(read(storage, this.#key));
  }

  has(id: number): boolean {
    return this.ids.has(id);
  }

  /** Marks or unmarks one event. Returns whether it is marked now. */
  toggle(id: number): boolean {
    const on = !this.ids.delete(id);
    if (on) this.ids.add(id);
    try {
      this.#storage?.setItem(this.#key, JSON.stringify([...this.ids].sort((a, b) => a - b)));
    } catch {
      // Storage full or blocked: the mark lasts until the page closes.
    }
    return on;
  }
}

function read(storage: Pick<Storage, "getItem"> | null, key: string): number[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is number => Number.isInteger(id)) : [];
  } catch {
    return [];
  }
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
