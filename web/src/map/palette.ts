// Every color here is listed in docs/art-direction.md.

export type Rgb = readonly [number, number, number];

export function rgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/** Low, base and high shade for each biome code in docs/contracts.md. */
export const TERRAIN: readonly (readonly [Rgb, Rgb, Rgb])[] = (
  [
    ["#2B4553", "#2F4B5A", "#4E656F"], // ocean deep
    ["#476773", "#4D707D", "#68848C"], // ocean shallow
    ["#A0A773", "#AEB57D", "#B9BE8C"], // grassland
    ["#B6AB79", "#C6BA84", "#CDC292"], // steppe
    ["#6A8255", "#738D5C", "#879C71"], // forest
    ["#4E6E53", "#55785A", "#6E8B6F"], // jungle
    ["#CAB787", "#DCC793", "#E0CD9F"], // desert
    ["#B3B7AD", "#C3C7BC", "#CBCDC1"], // tundra
    ["#DBDAD4", "#EEEDE6", "#EFEDE5"], // snow
    ["#83796D", "#8E8476", "#9E9586"], // mountain
  ] as const
).map(([low, base, high]) => [rgb(low), rgb(base), rgb(high)] as const);

export const FIRST_LAND_BIOME = 2;
export const COAST_FOAM = "#8FAAB0";
export const RIVER = "#4D707D";
export const LABEL_INK = "#2A2620";
export const OCEAN_DEEP = "#2F4B5A";
