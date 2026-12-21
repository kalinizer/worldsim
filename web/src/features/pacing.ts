import type { Speed } from "../contract";
import type { Feature, World } from "../feature";
import { seasonAngleAt, seasonName } from "../map/season";
import { make } from "../ui/dom";
import { splitYear } from "../year";
import { budgetText, GENERATION, harvestLine, generationSince, milestonePassed, PRESETS, roman, SPEED_KEYS } from "./pacing-logic";
import "./pacing.css";

/** Slow-time lens key: hold it to watch at one year every ten seconds. */
const LENS = "z";
const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;

/**
 * Small pacing tools: number keys for speeds (0038), named presets (0018), the years a minute gives
 * (0014), one generation and pause (0029), a slow-time lens (0040), a season strip (0004), the
 * greatest power and the generation beside the year (0020, 0039), Roman numerals while the world is
 * young (0030) and watch-time milestones (0041).
 */
export function setUp(world: World): Feature {
  const { store } = world;
  let firstCity: number | null = null;
  let watched = 0;
  let lastYear = store.year;
  let generationEnd: number | null = null;
  let lensFrom: Speed | null = null;

  // Under the speed buttons.
  const budget = make("span", { class: "caption pacing-budget" });
  const presets = make("span", { class: "pacing-presets" }, ...PRESETS.map((preset) => {
    const chip = make("button", { type: "button", class: "pacing-chip", title: preset.hint }, preset.name);
    chip.addEventListener("click", () => world.setSpeed(preset.speed));
    return chip;
  }));
  const generation = make("button", { type: "button", class: "pacing-chip", title: `Play ${GENERATION} years, then pause` }, `+${GENERATION} years`);
  generation.addEventListener("click", () => {
    generationEnd = store.year + GENERATION;
    if (world.speed() === 0 || world.speed() < 5) world.setSpeed(5);
  });
  document.querySelector(".speed .rate")?.append(budget, make("span", { class: "pacing-row" }, presets, generation));

  // Beside the year.
  const strip = make("span", { class: "pacing-seasons", "aria-hidden": "true" }, ...SEASONS.map((s) => make("i", { "data-season": s }, s[0]!)));
  const line = make("span", { class: "caption pacing-line" });
  const clock = make("span", { class: "pacing-roman" });
  document.querySelector(".time .year")?.append(clock, strip);
  document.querySelector(".time > div")?.append(line);

  const toast = make("p", { class: "panel pacing-toast", role: "status", hidden: true });
  document.body.append(toast);
  let toastTimer = 0;

  function showSeason(): void {
    const name = seasonName(seasonAngleAt(performance.now() / 1000));
    for (const item of strip.children) item.classList.toggle("now", (item as HTMLElement).dataset.season === name);
    if ((SEASONS as readonly string[]).includes(name)) strip.title = harvestLine(name as (typeof SEASONS)[number]);
  }
  window.setInterval(showSeason, 1_000);
  showSeason();

  // The lens works on key up too, which features do not get, so it listens itself.
  const typing = (event: KeyboardEvent) => event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
  window.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== LENS || event.repeat || typing(event) || lensFrom !== null) return;
    const speed = world.speed();
    if (speed === 0 || speed === 0.1) return;
    lensFrom = speed;
    world.setSpeed(0.1);
  });
  window.addEventListener("keyup", (event) => {
    if (event.key.toLowerCase() !== LENS || lensFrom === null) return;
    world.setSpeed(lensFrom);
    lensFrom = null;
  });

  return {
    frame(changes, view) {
      budget.textContent = budgetText(world.speed());
      if (firstCity === null && [...store.standing.values()].some((s) => s.size >= 2)) firstCity = store.year;
      if (changes && view.live) {
        const before = watched;
        if (store.year > lastYear && store.year - lastYear <= 4) watched += store.year - lastYear;
        const passed = milestonePassed(before, watched);
        if (passed !== null) {
          toast.textContent = `You have watched ${passed.toLocaleString("en-US")} years of this world.`;
          toast.hidden = false;
          clearTimeout(toastTimer);
          toastTimer = window.setTimeout(() => (toast.hidden = true), 5_000);
        }
      }
      lastYear = store.year;
      if (generationEnd !== null && store.year >= generationEnd) {
        generationEnd = null;
        world.setSpeed(0);
      }
      const leader = store.realms()[0];
      const gen = generationSince(firstCity, store.year);
      line.textContent = [leader ? `Greatest: ${leader.name}` : "", gen !== null ? `Generation ${gen} since the first town` : ""].filter(Boolean).join(" · ");
      const young = store.furthestAge <= 1;
      clock.textContent = young ? ` ${roman(Math.abs(Number(splitYear(store.year).number.replaceAll(",", ""))))}` : "";
    },
    key(key) {
      const speed = SPEED_KEYS[key];
      if (speed === undefined) return false;
      world.setSpeed(speed);
      return true;
    },
  };
}
