/** 0259: builders walk around a building site when the camera is this close or closer. */
export const BUILDER_ZOOM = 4;
/** Builders per site. */
export const BUILDERS = 3;

/** Where builder `k` of a site stands at time `t` (seconds): each walks its own small loop around
 * the site, at its own pace, so they never move in step. */
export function builderAt(x: number, y: number, k: number, t: number): { x: number; y: number } {
  const speed = 0.6 + 0.25 * k;
  const angle = t * speed + (k * 2 * Math.PI) / BUILDERS;
  const reach = 2 + (k % 2);
  return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach * 0.5 };
}
