import type { Livelihood } from "../contract";
import type { Fact } from "./city-life-facts";

/** A town and what it knew, everything the text of its ordinary life is made from. */
export interface TownContext {
  id: number;
  name: string;
  civId: number;
  civName: string;
  civAge: number;
  government: number;
  /** 0 to 17, see TRADITIONS. */
  culture: number;
  biome: number;
  river: boolean;
  coast: boolean;
  goods: string[];
  /** 0 camp to 7 metropolis. */
  size: number;
  population: number;
  foundedYear: number;
  endedYear: number | null;
  /** The year the page shows, or the year the town ended. */
  nowYear: number;
  formerNames: string[];
  /** Who held it, oldest first. */
  owners: Owner[];
  facts: Fact[];
  populationHistory: number[];
  /** What the core says about the realm's ordinary life, once it has answered. */
  life: Livelihood | null;
  /** The year the latest value of `life` is for: now, or the year the realm ended. */
  lifeYear: number;
  /** The same for the nearest foreign realm. */
  foreignLife: Livelihood | null;
  /** A town of another realm, the nearest one. */
  foreign: Foreign | null;
  /** A town it trades with along a route. */
  link: Link | null;
}

export interface Owner {
  civ: number;
  name: string;
  from: number;
  to: number | null;
  /** True when the realm itself is gone. */
  gone: boolean;
}

export interface Foreign {
  town: string;
  civName: string;
  civId: number;
  culture: number;
  civAge: number;
  government: number;
}

export interface Link {
  town: string;
  civName: string;
  culture: number;
  /** ROUTE kind, 0 caravan, 1 sea, 2 rail, 3 highway, 4 air. */
  kind: number;
  openedYear: number;
  /** The latest thing that happened in the other town, if anything. */
  news: string | null;
}

export type Item =
  | { kind: "p"; text: string }
  | { kind: "quote"; text: string; by: string }
  | { kind: "label"; text: string }
  | { kind: "spark"; values: number[]; text: string };

export interface Section {
  key: string;
  title: string;
  items: Item[];
}

export interface PersonCard {
  name: string;
  age: number;
  job: string;
  year: number;
  story: string[];
  /** Real events the story leans on. */
  facts: Fact[];
  look: { id: number; age: number };
}

export interface Life {
  person: PersonCard;
  sections: Section[];
}

export interface Pick {
  /** Which person, 0 is the first. */
  nth: number;
  /** The year of the meeting. */
  year: number;
}
