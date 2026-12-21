import type { Speed } from "../contract";

/** 0038: number keys pick speeds, slowest to fastest, as in Paradox games. */
export const SPEED_KEYS: Readonly<Record<string, Speed>> = { "1": 0.5, "2": 1, "3": 5, "4": 25, "5": 100 };

/** 0018: speeds named for how you watch. */
export const PRESETS: readonly { name: string; speed: Speed; hint: string }[] = [
  { name: "Documentary", speed: 0.1, hint: "One year every ten seconds, to watch things get built" },
  { name: "Chronicle", speed: 5, hint: "Five years a second, to follow the story" },
  { name: "Centuries", speed: 100, hint: "A hundred years a second, to see the long arc" },
];

/** 0029: a generation, in years. */
export const GENERATION = 25;

/** 0041: watch-time milestones, in years watched. */
export const MILESTONES = [100, 500, 1_000, 2_000, 3_000, 5_000] as const;

/** 0014: how many years a minute of real time gives at a speed. */
export function yearsPerMinute(speed: Speed): number {
  return Math.round(speed * 60);
}

export function budgetText(speed: Speed): string {
  if (speed === 0) return "";
  const perMinute = yearsPerMinute(speed);
  return perMinute >= 1_000 ? `${(perMinute / 1_000).toFixed(1)}k years a minute` : `${perMinute} years a minute`;
}

/** 0030: Roman numerals, for the clock of a world still in its tribal and ancient ages. */
export function roman(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "N";
  const parts: [number, string][] = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let out = "";
  for (const [size, mark] of parts) {
    while (n >= size) {
      out += mark;
      n -= size;
    }
  }
  return out;
}

/** 0039: generations since the first city, or null before there is one. */
export function generationSince(firstCity: number | null, year: number): number | null {
  if (firstCity === null || year < firstCity) return null;
  return Math.floor((year - firstCity) / GENERATION) + 1;
}

/** 0041: the milestone just passed, if any. */
export function milestonePassed(before: number, after: number): number | null {
  return MILESTONES.find((m) => before < m && after >= m) ?? null;
}

/** 0110: when each land gathers its harvest, by season, for the season strip. Biome names as the
 * map shows them. Steppe herders count the summer fattening of the herds as their harvest. */
export const HARVESTS: Readonly<Record<"Spring" | "Summer" | "Autumn" | "Winter", readonly string[]>> = {
  Spring: ["jungle gardens"],
  Summer: ["steppe herds", "tundra berries", "jungle gardens"],
  Autumn: ["grassland grain", "forest farms", "desert dates"],
  Winter: ["jungle gardens", "desert oases"],
};

/** The season strip's hover line: what is gathered now and what is next. */
export function harvestLine(season: keyof typeof HARVESTS): string {
  const order = ["Spring", "Summer", "Autumn", "Winter"] as const;
  const next = order[(order.indexOf(season) + 1) % 4]!;
  const list = (items: readonly string[]) => (items.length <= 1 ? (items[0] ?? "nothing") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
  return `${season}: harvest of ${list(HARVESTS[season])}. Next, in ${next.toLowerCase()}: ${list(HARVESTS[next])}.`;
}
