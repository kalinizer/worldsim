import type { Feature, World } from "../feature";
import { make } from "../ui/dom";
import { renderOffline } from "./music-engine";
import { ageOf, COLLAPSE, DISASTER, HIDDEN_SECONDS, HUSH_SECONDS, loadVolume, moodOf, RELIGION, saveVolume } from "./music-logic";
import { Player } from "./music-player";
import "./music.css";

/** A music note, 18 x 18 line icon. */
const NOTE = "M7 13.5V3.5l7-1.5v10M7 13.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0z";
/** How often the mood is looked at again, in milliseconds. */
const LOOK_MS = 1000;

/** Music made by code, one style per age. Off until the player clicks it. */
export function setUp(world: World): Feature {
  // The offline renderer is for the browser tests, which ask for it with ?music-test.
  if (new URLSearchParams(location.search).has("music-test")) Object.assign(window, { renderMusic: renderOffline });

  const player = new Player(world.info.seed);
  let on = false;
  let volume = loadVolume();
  let lastDisaster: number | null = null;
  let lastLook = 0;
  let hiddenTimer = 0;

  const slider = make("input", { type: "range", min: "0", max: "100", step: "1", "aria-label": "Music volume" });
  slider.value = String(Math.round(volume * 100));
  const popover = make("div", { class: "panel music-volume", role: "group", "aria-label": "Music", hidden: true }, make("span", { class: "label" }, "Music"), slider);
  document.body.append(popover);
  const tool = world.addTool("Music", "m", NOTE, () => toggle());

  function place(): void {
    const at = tool.getBoundingClientRect();
    popover.style.top = `${at.bottom + 8}px`;
    popover.style.right = `${Math.max(8, window.innerWidth - at.right)}px`;
  }

  function toggle(next = !on): void {
    on = next;
    tool.setAttribute("aria-pressed", String(on));
    popover.hidden = !on;
    if (on) {
      place();
      listen();
      void player.start(volume);
    } else {
      player.stop();
    }
  }

  slider.addEventListener("input", () => {
    volume = Number(slider.value) / 100;
    player.setVolume(volume);
    saveVolume(volume);
  });
  popover.addEventListener("keydown", (event) => {
    if (event.key === "Escape") tool.focus();
  });
  window.addEventListener("resize", () => on && place());

  // A page nobody sees stops making sound after a while.
  document.addEventListener("visibilitychange", () => {
    window.clearTimeout(hiddenTimer);
    player.setHidden(document.hidden);
    if (!on) return;
    if (document.hidden) hiddenTimer = window.setTimeout(() => player.stop(), HIDDEN_SECONDS * 1000);
    else void player.start(volume);
  });

  function listen(): void {
    const store = world.store;
    const golden = store.realms().some((civ) => civ.golden);
    const top = store.realms()[0];
    const culture = top ? store.folks.get(top.folk)?.culture : undefined;
    const mood = { ...moodOf(store.stats[store.stats.length - 1], golden, store.year, lastDisaster), ...(culture === undefined ? {} : { culture }) };
    player.listen(ageOf(store.furthestAge), mood, world.speed() === 0);
  }

  return {
    frame(changes, now) {
      if (!on || !changes) return;
      for (const event of changes.events) {
        if (event.type === DISASTER) lastDisaster = event.year;
        if (!now.live) continue;
        // 1023: a great collapse is met with silence; 1039: a new faith with a swell of voices.
        if (event.epoch && event.type === COLLAPSE) player.hush(HUSH_SECONDS);
        else if (event.epoch) player.bell();
        if (event.type === RELIGION && event.text.startsWith("A new faith")) player.choir();
      }
      const time = performance.now();
      if (time - lastLook < LOOK_MS) return;
      lastLook = time;
      listen();
    },
    key(key) {
      if (key !== "m") return false;
      toggle();
      return true;
    },
  };
}
