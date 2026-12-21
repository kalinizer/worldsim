/**
 * 0430: banner patterns come from the people's culture, so realms of one culture fly kin banners and
 * tell themselves apart by color and emblem. Indexes into the banner patterns of ui/icons.ts, one per
 * entry of TRADITIONS (map/deep/traditions.ts), in its order. Unknown cultures keep the realm's own pattern.
 */
export const CULTURE_PATTERNS: readonly number[] = [4, 5, 2, 1, 3, 1, 4, 2, 5, 5, 3, 1, 2, 3, 4, 1, 2, 3];

export function bannerPattern(culture: number | undefined, own: number): number {
  return culture === undefined ? own : (CULTURE_PATTERNS[culture] ?? own);
}
