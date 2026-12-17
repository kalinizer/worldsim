import { CONTRACT_VERSION, type Changes, type CityDetail, type CivDetail, type FromWorker, type ToWorker, type WorldInfo } from "./contract";
import { Sim } from "./core-pkg/world_sim_core";
import { Pacer } from "./pacer";

type Post = (message: FromWorker, transfer: ArrayBuffer[]) => void;

/** Time spent on ticks per beat. Beats come every 33 ms, so messages still get through. */
const TICK_BUDGET_MS = 25;

/** Runs the core and answers messages. Kept apart from the worker so tests can use it. */
export class SimHost {
  #memory: WebAssembly.Memory;
  #post: Post;
  #clock: () => number;
  #pacer = new Pacer();
  #sim: Sim | null = null;
  #regionSlots = 0;

  constructor(memory: WebAssembly.Memory, post: Post, clock: () => number) {
    this.#memory = memory;
    this.#post = post;
    this.#clock = clock;
  }

  handle(message: ToWorker): void {
    if (message.kind === "init") {
      this.#start(message.seed);
      return;
    }
    const sim = this.#sim;
    if (!sim) throw new Error(`"${message.kind}" arrived before "init"`);
    switch (message.kind) {
      case "setSpeed":
        this.#pacer.setSpeed(message.yearsPerSecond, this.#clock());
        break;
      case "step":
        sim.tick();
        this.#sendFrame(sim);
        break;
      case "getCiv": {
        const detail = JSON.parse(sim.civ_detail_json(message.id)) as CivDetail | null;
        this.#post({ kind: "civ", requestId: message.requestId, detail }, []);
        break;
      }
      case "getCity": {
        const detail = JSON.parse(sim.city_detail_json(message.id)) as CityDetail | null;
        this.#post({ kind: "city", requestId: message.requestId, detail }, []);
        break;
      }
    }
  }

  /** One beat of the clock: run the years that are due and report them together. */
  beat(): void {
    const sim = this.#sim;
    if (!sim) return;
    const years = this.#pacer.run(this.#clock, TICK_BUDGET_MS, () => sim.tick());
    if (years > 0) this.#sendFrame(sim);
  }

  #start(seed: number): void {
    const version = Sim.contract_version();
    if (version !== CONTRACT_VERSION) {
      throw new Error(`The core uses contract version ${version}, but the page expects ${CONTRACT_VERSION}. Rebuild the core.`);
    }
    this.#sim?.free();
    const sim = new Sim(seed);
    this.#sim = sim;
    this.#pacer.setSpeed(0, this.#clock());

    const world = JSON.parse(sim.world_json()) as WorldInfo;
    const cells = world.width * world.height;
    this.#regionSlots = world.regionCount + 1;

    const biome = this.#copyU8(sim.biome_ptr(), cells);
    const elevation = this.#copyU8(sim.elevation_ptr(), cells);
    const flags = this.#copyU8(sim.flags_ptr(), cells);
    const plate = this.#copyU8(sim.cell_plate_ptr(), cells);
    const cellRegion = this.#copyU16(sim.cell_region_ptr(), cells);
    this.#post({ kind: "ready", world, biome, elevation, plate, flags, cellRegion }, [
      biome.buffer,
      elevation.buffer,
      plate.buffer,
      flags.buffer,
      cellRegion.buffer,
    ]);
    this.#sendFrame(sim);
  }

  #sendFrame(sim: Sim): void {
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
    this.#post({ kind: "frame", changes, lands }, Object.values(lands).map((array) => array.buffer));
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
