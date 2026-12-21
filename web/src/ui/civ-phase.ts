/**
 * 1272: where a realm stands in the long cycle of rise and fall, from what the panel already knows:
 * growth over the last decades, how steady it is and its purse. Words, not a prediction.
 */
export type Phase = "growth" | "strain" | "crisis" | "recovery";

export const PHASE_TEXT: Readonly<Record<Phase, { label: string; note: string }>> = {
  growth: { label: "Growth", note: "more people each decade, and steady" },
  strain: { label: "Strain", note: "still growing, but the purse or the peace is thin" },
  crisis: { label: "Crisis", note: "shrinking or close to breaking" },
  recovery: { label: "Recovery", note: "growing again after hard decades" },
};

export function phaseOf(d: { populationHistory: readonly number[]; stability: number; treasuryHistory: readonly number[] }): Phase {
  const pop = d.populationHistory;
  const last = pop.at(-1) ?? 0;
  const before = pop.at(-3) ?? pop[0] ?? last;
  const peak = Math.max(0, ...pop);
  const growing = last > before * 1.03;
  const shrinking = last < before * 0.95;
  if (d.stability < 0.35 || shrinking) return "crisis";
  // Well below its best, but climbing: coming back.
  if (growing && peak > 0 && last < peak * 0.75) return "recovery";
  const purse = d.treasuryHistory.at(-1) ?? 0;
  if (d.stability < 0.55 || purse < 0 || !growing) return "strain";
  return "growth";
}
