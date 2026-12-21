import type { Battle } from "../contract";
import { WAR_GAP } from "./battlefields-logic";

/** 0848: one war, as the fights between two realms with no pause of `WAR_GAP` years. */
export interface WarPage {
  key: string;
  /** The two realms, lower id first. */
  a: number;
  b: number;
  from: number;
  to: number;
  battles: Battle[];
  fallen: number;
  winsA: number;
  winsB: number;
  /** The named fight with the most dead, or null. */
  decisive: Battle | null;
}

/** Wars from all battles so far, newest first. */
export function warPages(battles: readonly Battle[]): WarPage[] {
  const open = new Map<string, WarPage>();
  const done: WarPage[] = [];
  const sorted = [...battles].sort((x, y) => x.year - y.year || x.id - y.id);
  for (const battle of sorted) {
    const [a, b] = battle.winner < battle.loser ? [battle.winner, battle.loser] : [battle.loser, battle.winner];
    const pair = `${a}-${b}`;
    let war = open.get(pair);
    if (war && battle.year - war.to >= WAR_GAP) {
      done.push(war);
      war = undefined;
    }
    if (!war) {
      war = { key: `${pair}-${battle.year}`, a, b, from: battle.year, to: battle.year, battles: [], fallen: 0, winsA: 0, winsB: 0, decisive: null };
      open.set(pair, war);
    }
    war.to = battle.year;
    war.battles.push(battle);
    war.fallen += battle.fallen;
    if (battle.winner === a) war.winsA++;
    else war.winsB++;
    if (battle.name && (!war.decisive || battle.fallen > war.decisive.fallen)) war.decisive = battle;
  }
  done.push(...open.values());
  return done.sort((x, y) => y.to - x.to || y.from - x.from || x.key.localeCompare(y.key));
}

/** Who came out ahead on the field, as a short line. */
export function warVerdict(war: WarPage, name: (civ: number) => string): string {
  if (war.winsA === war.winsB) return "Neither side won more fights";
  const [ahead, wins, losses] = war.winsA > war.winsB ? [war.a, war.winsA, war.winsB] : [war.b, war.winsB, war.winsA];
  return wins + losses === 1 ? `${name(ahead)} won the only fight` : `${name(ahead)} won ${wins} of ${wins + losses} fights`;
}
