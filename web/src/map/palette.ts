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

/** Color and dark color for civ numbers 1 to 12. Slot 0 is for tribes, which have no color of their own. */
export const CIV_COLORS = [
  ["#8E8476", "#635C53"], // tribes: stone
  ["#B8453A", "#813029"], // crimson
  ["#C46A2E", "#894A20"], // rust
  ["#D4A02F", "#947021"], // ochre
  ["#8A8F2E", "#616420"], // olive
  ["#3E9A6E", "#2B6C4D"], // jade
  ["#2C8C98", "#1F626A"], // teal
  ["#5EA1D0", "#427192"], // sky
  ["#3B5FAE", "#29427A"], // cobalt
  ["#7457A8", "#513D76"], // violet
  ["#C05A8C", "#863F62"], // rose
  ["#7A2C3C", "#551F2A"], // burgundy
  ["#56637A", "#3C4555"], // slate
] as const;

export const PAPER = "#F3ECDD";
/** The same as --canvas in style.css: the darkest ink, used to dim the map. */
export const CANVAS = "#11100E";
export const WAR = "#D2573F";
export const NEUTRAL = "#8A857A";
/** One color per event type code. */
export const EVENT_COLORS = [WAR, "#D4A85A", "#5FAE7B", "#5EA1D0", NEUTRAL, "#7457A8", "#C46A2E", "#C05A8C", "#D4A02F", "#2C8C98", "#3B5FAE"] as const;

/** Colors of the later ages. */
export const LATER = {
  brick: "#9A4F3C",
  steel: "#7E8C99",
  glass: "#9CC4D6",
  light: "#FFD98A",
  smog: "#6B6459",
  fallout: "#A8B84A",
  night: "#0E1626",
  space: "#0B0E18",
  mars: "#B5583A",
  moon: "#C9C6BD",
} as const;
