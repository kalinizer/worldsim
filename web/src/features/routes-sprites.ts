import { ROUTE } from "../contract";

/** Color-index grids for paintSprite, facing right. `down` is the grid for moving along a column. */
export interface Look {
  side: readonly string[];
  down?: readonly string[];
}

const SHIP = ["...66...", "..5555..", "..5225..", "..5225..", "..5885..", "..5555..", "..5555..", "...55..."];

export const LOOKS: Record<string, Look> = {
  camel: {
    side: ["........", "..5..33.", ".5513.3.", ".3333.3.", ".33333..", ".33333..", ".3.3.3..", ".1.1.1.."],
  },
  wagon: {
    side: ["........", "..2222..", ".222222.", ".555555.", ".444444.", ".818818.", "..8..8..", "........"],
  },
  galley: {
    side: ["........", "...1....", "..212...", "..222...", "..1.....", "6555556.", ".88888..", "1.1.1.1."],
    down: SHIP,
  },
  tallShip: {
    side: ["..1..1..", ".21.21..", ".22.22..", ".21.21..", "..1..1..", "6555555.", ".88888..", "........"],
    down: SHIP,
  },
  steamship: {
    side: ["....1...", "...181..", "..22222.", "..2b2b2.", "5555555.", "6555556.", ".88888..", "........"],
    down: SHIP,
  },
  containerShip: {
    side: ["........", "........", "9da9da..", "9da9da.2", "5555555.", "6555556.", ".88888..", "........"],
    down: SHIP,
  },
  loco: { side: ["....1.", "885551", "555555", ".1..1."], down: [".11.", "6556", "5555", "5555", "6556", ".11."] },
  car: { side: ["......", "999999", "988889", ".1..1."], down: [".99.", "9889", "9889", "9889", "9889", ".99."] },
  truck: { side: ["55555.", "555566", "5555bb", ".1..1."], down: ["5555", "5555", "5555", "6bb6", "6666", "1..1"] },
  plane: { side: ["........", "...2....", "2..22...", "2255552b", "2..22...", "...2....", "........", "........"] },
  jet: { side: ["........", "........", "...c....", "cacccccb", "...c....", "........", "........", "........"] },
};


/** What drives along a route: the looks of its vehicle, front first. Trains have a few wagons. */
export function vehicleLooks(kind: number, age: number): string[] {
  if (kind === ROUTE.caravan) return [age < 3 ? "camel" : "wagon"];
  if (kind === ROUTE.sea) return [age < 3 ? "galley" : age === 3 ? "tallShip" : age === 4 ? "steamship" : "containerShip"];
  if (kind === ROUTE.rail) return ["loco", "car", "car", "car"];
  if (kind === ROUTE.highway) return [age < 3 ? "wagon" : "truck"];
  return [age >= 7 ? "jet" : "plane"];
}

export function turned(grid: readonly string[]): string[] {
  return [...grid[0]!].map((_, x) => grid.map((row) => row[x]).join(""));
}

/** 0 right, 1 left, 2 down, 3 up. */
export function facing(look: Look, direction: number): string[] {
  const down = look.down ?? turned(look.side);
  if (direction === 0) return [...look.side];
  if (direction === 1) return look.side.map((row) => [...row].reverse().join(""));
  return direction === 2 ? [...down] : [...down].reverse();
}
