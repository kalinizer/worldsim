import { expect, test } from "vitest";
import { GOOD_ICONS } from "../src/ui/goods-icons";
import { paintSprite } from "../src/sprites/paint";

test("every good has an 8x8 icon that paints in palette colors", () => {
  const goods = ["Grain", "Horses", "Timber", "Spices", "Salt", "Fish", "Furs", "Copper", "Iron", "Gold", "Gems", "Coal", "Oil", "Rare earths"];
  for (const good of goods) {
    const grid = GOOD_ICONS[good]!;
    expect(grid, good).toHaveLength(8);
    for (const row of grid) expect(row, good).toHaveLength(8);
    expect(() => paintSprite(grid, "#ff0000", "#880000"), good).not.toThrow();
  }
});
