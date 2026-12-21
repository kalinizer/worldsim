import { ARMY_GRIDS, DIGITS, DUST, SIEGE_RING } from "./features/armies-logic";
import { SWORDS } from "./features/battlefields-logic";
import { COLLAPSE, GHOST_TOWN } from "./features/collapse-logic";
import { WILTED } from "./features/famine-logic";
import { TOMB } from "./features/tombs-logic";
import { BUILDING_STAGES } from "./sprites/building-stages";
import { ALL_SETTLEMENT_GRIDS } from "./sprites/grids";
import { GOOD_ICONS } from "./ui/goods-icons";
import { MASCOTS } from "./ui/mascots";

/** 1010: every sprite grid the page draws, grouped for review. */
export function galleryGroups(): { title: string; sprites: { name: string; grid: readonly string[] }[] }[] {
  const named = (entries: Iterable<[string, readonly string[]]>) => [...entries].map(([name, grid]) => ({ name, grid }));
  const kinds = ["foot", "riders", "siege train", "fleet", "armor", "air"];
  return [
    { title: "Settlements", sprites: named(Object.entries(ALL_SETTLEMENT_GRIDS)) },
    { title: "Building sites", sprites: named(Object.entries(BUILDING_STAGES)) },
    { title: "Armies", sprites: [...ARMY_GRIDS.map((grid, i) => ({ name: kinds[i] ?? `kind ${i}`, grid })), { name: "siege works", grid: SIEGE_RING }, { name: "battlefield", grid: SWORDS }] },
    { title: "Strength digits", sprites: DIGITS.slice(1).map((grid, i) => ({ name: String(i + 1), grid })) },
    { title: "Moments", sprites: [...DUST.map((grid, i) => ({ name: `dust ${i + 1}`, grid })), ...COLLAPSE.map((grid, i) => ({ name: `fall ${i + 1}`, grid })), { name: "ghost town", grid: GHOST_TOWN }, { name: "famine", grid: WILTED }, { name: "tomb", grid: TOMB }] },
    { title: "Goods", sprites: named(Object.entries(GOOD_ICONS)) },
    { title: "Animal signs", sprites: MASCOTS.map((m) => ({ name: m.name, grid: m.grid })) },
  ];
}
