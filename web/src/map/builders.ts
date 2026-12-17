import type { Civ, Faith, Folk, Lands, Settlement } from "../contract";
import { FIRST_LAND_BIOME } from "./palette";
import { adapt, codeOf, faithCode, faithStyle, folkStyle, grand, humble, type FaithStyle, type Style } from "./deep/styles";
import { lettersOf } from "./deep/kit";
import type { Letters } from "../sprites/draw";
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
  readonly #codes = new Map<number, { codes: string[]; style: Style }>();
  readonly #faiths = new Map<number, { code: string; style: FaithStyle }>();

  constructor(seed: number, kin: Kin, biomeAt: (x: number, y: number) => number) {
    this.#seed = seed;
    this.#kin = kin;
    this.#biomeAt = biomeAt;
  }

  /** How this people builds in this land. `school` is 0, 1 or 2. */
  style(folk: number, biome: number, school: number): { codes: string[]; style: Style } {
    const key = (folk * 16 + biome) * 3 + school;
    let found = this.#codes.get(key);
    if (!found) {
      let home = this.#styles.get(folk);
      if (!home) this.#styles.set(folk, (home = folkStyle(this.#seed, folk, this.#kin.folks)));
      const style = adapt(home, biome, school, this.#kin.folks.get(folk)?.culture);
      this.#codes.set(key, (found = { style, codes: [style, humble(style), grand(style)].map(codeOf) }));
    }
    return found;
  }

  /** The same for a sprite: the style and the colors it is drawn with. */
  look(folk: number, biome: number, school: number, age: number): { code: string; style: Style; letters: Letters } {
    const { codes, style } = this.style(folk, Math.max(FIRST_LAND_BIOME, biome), school);
    const era = age < 2 ? 0 : 1;
    return { code: `${codes[0]}${biome}${era}`, style, letters: lettersOf({ style, biome: Math.max(FIRST_LAND_BIOME, biome), era }) };
  }

  faith(id: number): { code: string; style: FaithStyle } | null {
    if (!id) return null;
    let found = this.#faiths.get(id);
    if (!found) {
      const style = faithStyle(this.#seed, id, this.#kin.faiths);
      this.#faiths.set(id, (found = { style, code: faithCode(style) }));
    }
    return found;
  }

  /** The people who live in a town, and the land it stands on. */
  home({ region, x, y }: Settlement, civ: Civ | undefined, lands: Lands | null): { folk: number; biome: number } {
    return { folk: lands?.folk[region] || civ?.folk || 0, biome: Math.max(FIRST_LAND_BIOME, this.#biomeAt(x, y)) };
  }

  of(settlement: Settlement, civ: Civ | undefined, lands: Lands | null): Builders {
    const { id, region } = settlement;
    const { folk, biome } = this.home(settlement, civ, lands);
    const here = this.style(folk, biome, id % 3);
    const faithId = lands?.faith[region] ?? 0;
    return {
      folk: here.codes,
      layout: here.style.layout,
      ruler: this.style(civ?.folk || folk, biome, id % 3).codes,
      faith: this.faith(faithId)?.code ?? "",
      faithColor: this.#kin.faiths.get(faithId)?.color ?? 0,
      biome,
    };
  }
}
