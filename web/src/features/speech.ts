import type { Feature, World } from "../feature";
import { SPEAK_QUEUE, toSpeak } from "./speech-logic";

/** 1264: the chronicle can read big new events aloud with the browser's own voice. Off until asked. */
export function setUp(world: World): Feature {
  const button = document.getElementById("read-aloud");
  if (!button || !("speechSynthesis" in window)) return {};
  button.hidden = false;
  let on = false;
  let waiting = 0;
  const voice = window.speechSynthesis;
  button.addEventListener("click", () => {
    on = !on;
    button.setAttribute("aria-pressed", String(on));
    if (!on) {
      voice.cancel();
      waiting = 0;
    }
  });
  return {
    frame(changes, view) {
      if (!on || !changes || !view.live || world.god.skipping) return;
      for (const line of toSpeak(changes.events)) {
        // Fast years would pile up talk, so lines beyond a short queue are left unsaid.
        if (waiting >= SPEAK_QUEUE) break;
        const said = new SpeechSynthesisUtterance(line);
        said.rate = 1.02;
        said.onend = said.onerror = () => (waiting = Math.max(0, waiting - 1));
        waiting++;
        voice.speak(said);
      }
    },
  };
}
