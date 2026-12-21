import { expect, test } from "vitest";
import { galleryGroups } from "../src/gallery-logic";
import { paintSprite } from "../src/sprites/paint";

test("the gallery shows every sprite group, and each sprite paints", () => {
  const groups = galleryGroups();
  expect(groups.length).toBeGreaterThanOrEqual(7);
  for (const group of groups) {
    expect(group.sprites.length, group.title).toBeGreaterThan(0);
    for (const sprite of group.sprites) expect(() => paintSprite(sprite.grid, "#ff0000", "#880000"), sprite.name).not.toThrow();
  }
});
