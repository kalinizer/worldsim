import {
  CONTRACT_VERSION, type Changes, type PersonTies, type CityDetail, type CivDetail, type Flock, type FromWorker, type GodAct, type GodSetup, type GodView,
  type HistoryEvent, type Outcome, type PastAct, type Quote, type Report, type SkipGoal, type ToWorker, type WorldInfo, type WorldSettings,
} from "./contract";
import { Sim } from "./core-pkg/world_sim_core";
import { Pacer } from "./pacer";

type Post = (message: FromWorker, transfer: ArrayBuffer[]) => void;

/** A page that stops answering, such as one the browser put to sleep, does not stop history. */
const PATIENCE_MS = 1_500;
/** Years per picture while a saved game loads. */
const LOAD_STEP = 10;
/** Skips longer than this show every second year. */
const LONG_SKIP = 60;
/** A skip "until something big" runs at least this long, so it does not stop at once. */
const CALM_YEARS = 8;

interface Skip {
  goal: SkipGoal;
  end: number;
  begun: number;
  step: number;
  /** What was already there when the skip began, so only news ends it. */
  before: Signs;
}

/** Things that end a skip "until something big". */
interface Signs {
  civ: number;
  ending: boolean;
  usurper: boolean;
  offers: number;
  omenNear: boolean;
}

/** Runs the core and answers messages. Kept apart from the worker so tests can use it. */
export class SimHost {
  #memory: WebAssembly.Memory;
  #post: Post;
  #clock: () => number;
  #pacer = new Pacer();
  #sim: Sim | null = null;
  #regionSlots = 0;
  /** When the last frame went out, or null once the page has drawn it. */
  #undrawn: number | null = null;
  #seed = 0;
  /** The settings of the world on screen, history seed included, so a second copy matches it. */
  #settings = "{}";
  /** Everything the player did, in order. */
  #acts: PastAct[] = [];
  #skip: Skip | null = null;

  constructor(memory: WebAssembly.Memory, post: Post, clock: () => number) {
    this.#memory = memory;
    this.#post = post;
    this.#clock = clock;
  }

  handle(message: ToWorker): void {
    if (message.kind === "init") {
      this.#start(message.seed, message.settings, message.past);
      return;
    }
    const sim = this.#sim;
    if (!sim) throw new Error(`"${message.kind}" arrived before "init"`);
    switch (message.kind) {
      case "setSpeed":
        this.#endSkip(sim, "");
        this.#pacer.setSpeed(message.yearsPerSecond, this.#clock());
        break;
      case "drawn":
        this.#undrawn = null;
        this.beat();
        break;
      case "step":
        sim.tick();
        this.#sendFrame(sim);
        break;
      case "act": {
        const outcome = this.#act(sim, message.act);
        this.#post({ kind: "acted", requestId: message.requestId, outcome, acts: [...this.#acts] }, []);
        if (outcome.done) this.#sendFrame(sim);
        break;
      }
      case "quote": {
        const { kind, target, choice } = message.act;
        this.#post({ kind: "quote", requestId: message.requestId, quote: JSON.parse(sim.quote_json(kind, target, choice)) as Quote }, []);
        break;
      }
      case "skip": {
        const god = godOf(sim);
        if (!god) break;
        this.#pacer.setSpeed(0, this.#clock());
        sim.begin_round();
        const begun = sim.year();
        this.#skip = { goal: message.goal, begun, end: begun + message.years, step: message.years > LONG_SKIP ? 2 : 1, before: signsOf(god) };
        this.beat();
        break;
      }
      case "stopSkip":
        this.#endSkip(sim, "You looked down early.");
        break;
      case "whatIf":
        this.#post({ kind: "whatIf", requestId: message.requestId, ...this.#compare(sim, message.without) }, []);
        break;
      case "getCiv": {
        const detail = JSON.parse(sim.civ_detail_json(message.id)) as CivDetail | null;
        this.#post({ kind: "civ", requestId: message.requestId, detail }, []);
        break;
      }
      case "getRegionGoods": {
        const goods = JSON.parse(sim.region_goods_json(message.region)) as string[] | null;
        this.#post({ kind: "regionGoods", requestId: message.requestId, goods: goods ?? [] }, []);
        break;
      }
      case "getTies": {
        const ties = JSON.parse(sim.person_ties_json(message.id)) as PersonTies | null;
        this.#post({ kind: "ties", requestId: message.requestId, ties }, []);
        break;
      }
      case "getCity": {
        const detail = JSON.parse(sim.city_detail_json(message.id)) as CityDetail | null;
        this.#post({ kind: "city", requestId: message.requestId, detail }, []);
        break;
      }
    }
  }

  /** One beat of the clock: run the next year if it is due and the page has drawn the last one. */
  beat(): void {
    const sim = this.#sim;
    const now = this.#clock();
    if (!sim || (this.#undrawn !== null && now - this.#undrawn < PATIENCE_MS)) return;
    if (this.#skip) return this.#skipOn(sim, this.#skip);
    const years = this.#pacer.due(now);
    if (years === 0) return;
    for (let i = 0; i < years; i++) sim.tick();
    this.#sendFrame(sim);
  }

  #act(sim: Sim, act: GodAct): Outcome {
    const year = sim.year();
    const outcome = JSON.parse(sim.act_json(act.kind, act.target, act.choice)) as Outcome;
    if (outcome.done) this.#acts.push({ year, kind: act.kind, target: act.target, choice: act.choice });
    return outcome;
  }

  #skipOn(sim: Sim, skip: Skip): void {
    for (let i = 0; i < skip.step && sim.year() < skip.end; i++) sim.tick();
    const { changes, god } = this.#sendFrame(sim);
    const reason = god ? stopReason(skip, changes, god) : null;
    if (reason !== null) this.#endSkip(sim, reason);
    else if (sim.year() >= skip.end) this.#endSkip(sim, "");
  }

  #endSkip(sim: Sim, reason: string): void {
    if (!this.#skip) return;
    this.#skip = null;
    this.#post({ kind: "skipped", report: JSON.parse(sim.report_json()) as Report | null, reason }, []);
  }

  /** Runs a second world next to this one, with the same acts but one. */
  #compare(sim: Sim, without: number): { here: Flock | null; there: Flock | null } {
    const other = Sim.with_settings(this.#seed, this.#settings);
    try {
      replay(other, this.#acts.filter((_, index) => index !== without), sim.year());
      return { here: JSON.parse(sim.summary_json()) as Flock | null, there: JSON.parse(other.summary_json()) as Flock | null };
    } finally {
      other.free();
    }
  }

  #start(seed: number, settings: WorldSettings | undefined, past?: { year: number; acts: PastAct[] }): void {
    const version = Sim.contract_version();
    if (version !== CONTRACT_VERSION) {
      throw new Error(`The core uses contract version ${version}, but the page expects ${CONTRACT_VERSION}. Rebuild the core.`);
    }
    this.#sim?.free();
    const sim = settings && Object.keys(settings).length > 0 ? Sim.with_settings(seed, JSON.stringify(settings)) : new Sim(seed);
    this.#sim = sim;
    this.#pacer.setSpeed(0, this.#clock());
    this.#seed = seed;
    this.#settings = settings ? JSON.stringify(settings) : "{}";
    this.#acts = [];
    this.#skip = null;

    const world = JSON.parse(sim.world_json()) as WorldInfo;
    const cells = world.width * world.height;
    this.#regionSlots = world.regionCount + 1;

    const biome = this.#copyU8(sim.biome_ptr(), cells);
    const elevation = this.#copyU8(sim.elevation_ptr(), cells);
    const flags = this.#copyU8(sim.flags_ptr(), cells);
    const plate = this.#copyU8(sim.cell_plate_ptr(), cells);
    const cellRegion = this.#copyU16(sim.cell_region_ptr(), cells);
    const setup = JSON.parse(Sim.god_setup_json()) as GodSetup;
    this.#post({ kind: "ready", world, biome, elevation, plate, flags, cellRegion, setup }, [
      biome.buffer,
      elevation.buffer,
      plate.buffer,
      flags.buffer,
      cellRegion.buffer,
    ]);
    if (past) {
      this.#acts = past.acts.map((act) => ({ ...act }));
      replay(sim, past.acts, past.year, () => {
        if ((sim.year() - world.startYear) % LOAD_STEP === 0) this.#sendFrame(sim, true);
      });
    }
    this.#sendFrame(sim);
  }

  #sendFrame(sim: Sim, quiet = false): { changes: Changes; god: GodView | null } {
    const changes = JSON.parse(sim.take_changes_json()) as Changes;
    const slots = this.#regionSlots;
    const lands = {
      owner: this.#copyU16(sim.region_owner_ptr(), slots),
      population: this.#copyU32(sim.region_population_ptr(), slots),
      faith: this.#copyU16(sim.region_faith_ptr(), slots),
      folk: this.#copyU16(sim.region_folk_ptr(), slots),
      state: this.#copyU8(sim.region_state_ptr(), slots),
      development: this.#copyU8(sim.region_development_ptr(), slots),
    };
    const view = godOf(sim);
    const god = view && { view, leading: this.#copyU8(sim.region_god_ptr(), slots), strength: this.#copyU8(sim.region_belief_ptr(), slots) };
    if (!quiet) this.#undrawn = this.#clock();
    const transfer = Object.values(lands).map((array) => array.buffer);
    if (god) transfer.push(god.leading.buffer, god.strength.buffer);
    this.#post({ kind: "frame", changes, lands, god, quiet, skipping: this.#skip !== null }, transfer);
    return { changes, god: view };
  }

  // A view breaks when WebAssembly memory grows, so each one is made, copied and dropped at once.
  #copyU8(pointer: number, length: number) {
    return new Uint8Array(this.#memory.buffer as ArrayBuffer, pointer, length).slice();
  }
  #copyU16(pointer: number, length: number) {
    return new Uint16Array(this.#memory.buffer as ArrayBuffer, pointer, length).slice();
  }
  #copyU32(pointer: number, length: number) {
    return new Uint32Array(this.#memory.buffer as ArrayBuffer, pointer, length).slice();
  }
}

function godOf(sim: Sim): GodView | null {
  return JSON.parse(sim.god_json()) as GodView | null;
}

/** Runs a fresh world to a year, doing every act in the year it was done. */
export function replay(sim: Sim, acts: readonly PastAct[], until: number, each: () => void = () => {}): void {
  let next = 0;
  const act = () => {
    for (; next < acts.length && acts[next]!.year <= sim.year(); next++) {
      const { kind, target, choice } = acts[next]!;
      sim.act_json(kind, target, choice);
    }
  };
  act();
  while (sim.year() < until) {
    sim.tick();
    act();
    each();
  }
}

function signsOf(god: GodView): Signs {
  return {
    civ: god.civ,
    ending: god.ending !== null,
    usurper: god.usurper !== null,
    offers: god.offers.length,
    omenNear: god.omen !== null && god.omen[0] - god.year <= 5,
  };
}

/** Why a skip should end now, or null. An ending always stops it. */
export function stopReason(skip: Pick<Skip, "goal" | "begun" | "before">, changes: Changes, god: GodView): string | null {
  const now = signsOf(god);
  if (now.ending && !skip.before.ending) return "The story has reached an end.";
  if (skip.goal === "life") return god.life === null ? "You died, and remembered who you are." : null;
  if (skip.goal !== "big") return null;
  if (now.civ !== skip.before.civ) return now.civ ? "Your people fell, and others took up your name." : "You have no people any more.";
  if (now.usurper && !skip.before.usurper) return "Someone has begun to speak in your voice.";
  if (changes.year - skip.begun < CALM_YEARS) return null;
  if (now.omenNear && !skip.before.omenNear) return "The disaster you saw is about to come.";
  if (now.offers > skip.before.offers) return "Someone waits for your answer.";
  const news = changes.events.find((event) => isBig(event, god.civ));
  return news ? news.text.replaceAll("*", "") : null;
}

function isBig(event: HistoryEvent, civ: number): boolean {
  return event.epoch || (event.major && event.civs.includes(civ));
}
