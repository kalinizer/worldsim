/** 0897, 0898: the most land each realm ever held, kept as the list of its regions at its peak. */
export class PeakLands {
  readonly #peak = new Map<number, { year: number; regions: number[] }>();

  /** Looks at who holds what this year and keeps any new peak. */
  record(owner: ArrayLike<number>, year: number): void {
    const held = new Map<number, number[]>();
    for (let r = 1; r < owner.length; r++) {
      const civ = owner[r] ?? 0;
      if (!civ) continue;
      let list = held.get(civ);
      if (!list) held.set(civ, (list = []));
      list.push(r);
    }
    for (const [civ, regions] of held) {
      const best = this.#peak.get(civ);
      if (!best || regions.length > best.regions.length) this.#peak.set(civ, { year, regions });
    }
  }

  peak(civ: number): { year: number; regions: number[] } | undefined {
    return this.#peak.get(civ);
  }
}

/** Great realms worth a ghost border: fallen within `within` years, with a peak of at least
 * `least` regions, newest fall first, at most `most`. */
export function ghostRealms(
  civs: Iterable<{ id: number; endedYear: number | null }>,
  peaks: PeakLands,
  year: number,
  least = 20,
  within = 300,
  most = 3,
): number[] {
  return [...civs]
    .filter((c) => c.endedYear !== null && c.endedYear <= year && year - c.endedYear < within && (peaks.peak(c.id)?.regions.length ?? 0) >= least)
    .sort((a, b) => b.endedYear! - a.endedYear! || a.id - b.id)
    .slice(0, most)
    .map((c) => c.id);
}

/** Cells on the edge of a set of regions: inside it, with a neighbor outside. Every other edge
 * cell is skipped, so the line reads as dashed. */
export function edgeCells(regions: ReadonlySet<number>, cellRegion: ArrayLike<number>, width: number, height: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = y * width + x;
      if (!regions.has(cellRegion[cell] ?? 0)) continue;
      const around = [y * width + ((x + 1) % width), y * width + ((x - 1 + width) % width), y > 0 ? cell - width : cell, y + 1 < height ? cell + width : cell];
      if (around.some((n) => !regions.has(cellRegion[n] ?? 0)) && (x + y) % 3 !== 0) out.push(cell);
    }
  }
  return out;
}
