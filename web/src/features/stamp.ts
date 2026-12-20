import { formatYear } from "../year";

/** 0969: the line stamped on a saved map picture: world, year, seeds and version. */
export function stampText(world: string, year: number, seeds: string, version: number): string {
  return `${world} · ${formatYear(year)} · ${seeds} · World history sim, contract ${version}`;
}
