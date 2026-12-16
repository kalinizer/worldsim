import type { FromWorker, ToWorker } from "./contract";
import init from "./core-pkg/world_sim_core";
import { SimHost } from "./sim-host";

const FRAME_MS = 1000 / 30;

function post(message: FromWorker, transfer: ArrayBuffer[] = []): void {
  self.postMessage(message, { transfer });
}

/** Reports the problem to the page and stops the clock, since the core may be in a bad state. */
function guard(work: () => void): void {
  try {
    work();
  } catch (error) {
    clearInterval(timer);
    post({ kind: "error", message: error instanceof Error ? error.message : String(error) });
  }
}

let timer: ReturnType<typeof setInterval> | undefined;

const host = init().then(({ memory }) => new SimHost(memory, post, () => performance.now()));

host.then(
  (ready) => {
    timer = setInterval(() => guard(() => ready.beat()), FRAME_MS);
  },
  (error: unknown) => post({ kind: "error", message: `The simulation could not load: ${String(error)}` }),
);

self.onmessage = (event: MessageEvent<ToWorker>) => {
  // Messages wait here until the core has loaded, and keep their order.
  host.then(
    (ready) => guard(() => ready.handle(event.data)),
    () => {},
  );
};
