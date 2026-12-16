import type { Civ, Faith, Folk, Lands, Settlement } from "../contract";
import { FIRST_LAND_BIOME } from "./palette";
import { codeOf, faithCode, faithStyle, folkStyle, adapt, type Style } from "./deep/styles";
import type { Builders } from "./deep/towns";

export interface Kin {
  readonly folks: ReadonlyMap<number, Folk>;
  readonly faiths: ReadonlyMap<number, Faith>;
}

/** Finds out who builds a settlement. The same people in the same land always build alike. */
export class BuilderBook {
  readonly #seed: number;
  readonly #biomeAt: (x: number, y: number) => number;
  readonly #kin: Kin;
  readonly #styles = new Map<number, Style>();
  readonly #codes = new Map<number, { code: string; style: Style }>();
  readonly #faiths = new Map<number, string>();

  constructor(seed: number, kin: Kin, biomeAt: (x: number, y: number) => number) {
    this.#seed = seed;
    this.#kin = kin;
    this.#biomeAt = biomeAt;
  }

  /** How this people builds in this land. `school` is 0, 1 or 2. */
  style(folk: number, biome: number, school: number): { code: string; style: Style } {
    const key = (folk * 16 + biome) * 3 + school;
    let found = this.#codes.get(key);
    if (!found) {
      let home = this.#styles.get(folk);
      if (!home) this.#styles.set(folk, (home = folkStyle(this.#seed, folk, this.#kin.folks)));
      const style = adapt(home, biome, school);
      this.#codes.set(key, (found = { style, code: codeOf(style) }));
    }
    return found;
  }

  of(settlement: Settlement, civ: Civ | undefined, lands: Lands | null): Builders {
    const { id, region, x, y } = settlement;
    const biome = Math.max(FIRST_LAND_BIOME, this.#biomeAt(x, y));
    const folk = lands?.folk[region] || civ?.folk || 0;
    const here = this.style(folk, biome, id % 3);
    const faithId = lands?.faith[region] ?? 0;
    let faith = faithId ? this.#faiths.get(faithId) : "";
    if (faith === undefined) this.#faiths.set(faithId, (faith = faithCode(faithStyle(this.#seed, faithId, this.#kin.faiths))));
    return {
      folk: here.code,
      layout: here.style.layout,
      ruler: this.style(civ?.folk || folk, biome, id % 3).code,
      faith,
      faithColor: this.#kin.faiths.get(faithId)?.color ?? 0,
      biome,
    };
  }
}
