import type { Civ, Settlement } from "../contract";
import type { Feature, View, World } from "../feature";
import { LATER, NEUTRAL } from "../map/palette";
import type { Moment } from "../store";
import { make } from "../ui/dom";
import { formatYear } from "../year";
import { decadeOf, Recorder, type Recorded } from "./timeline-record";
import { addMark } from "./timeline-marks";
import "./timeline.css";

const ICON = "M9 2.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM9 5v4l2.6 1.6";
const AGE_BAND = [NEUTRAL, "#5FAE7B", "#D4A85A", "#5EA1D0", LATER.brick, LATER.steel, LATER.glass, LATER.mars];
/** Decades per second while history replays. */
const REPLAY = 12;

/** A View for a recorded decade. Cheap enough to build while dragging. */
export function viewOf(recorded: Recorded, year: number): View {
  const civs: ReadonlyMap<number, Civ> = recorded.civs;
  const standing: ReadonlyMap<number, Settlement> = recorded.standing;
  const moment: Moment = {
    year,
    civs,
    standing,
    isCapital: (s) => {
      const civ = civs.get(s.civ);
      return civ !== undefined && civ.stage > 0 && civ.capital === s.id;
    },
  };
  return { year, moment, lands: recorded.lands, live: false };
}

export function setUp(world: World): Feature {
  const recorder = new Recorder();
  const dirtyCivs = new Set<number>();
  const dirtySettlements = new Set<number>();
  const { store } = world;

  const slider = make("input", { type: "range", class: "tl-slider", "aria-label": "Year", step: "10", min: "0", max: "0", value: "0" });
  const chart = make("canvas", { class: "tl-chart", "aria-hidden": "true" });
  const ticks = make("div", { class: "tl-ticks" });
  const tip = make("div", { class: "tl-tip", role: "tooltip", hidden: true });
  const year = make("div", { class: "tl-year", "aria-live": "polite" });
  const note = make("div", { class: "tl-note" });
  const play = make("button", { type: "button", class: "tl-play", "aria-label": "Replay history", "aria-pressed": "false" }, "Play");
  const back = make("button", { type: "button", class: "tl-back" }, "Back to now");
  // 0019: mark a year and come back to it later.
  const mark = make("button", { type: "button", class: "tl-back", title: "Remember this year on the timeline" }, "Mark year");
  const markList = make("select", { class: "tl-marks", "aria-label": "Marked years", hidden: true });
  let marks: { year: number; at: number }[] = [];
  const bar = make(
    "section",
    { id: "timeline", class: "panel", "aria-label": "Timeline", hidden: true },
    make("div", { class: "tl-top" }, year, note, play, back, mark, markList),
    make("div", { class: "tl-track" }, chart, ticks, slider, tip),
  );
  document.body.append(bar);

  let open = false;
  let looking = false;
  let replaying = false;
  let pending: number | null = null;
  let shownYear = 0;
  let lastDecades = -1;
  let drawnAt = 0;
  let epochsSeen = 0;
  const epochTicks: { year: number; el: HTMLElement }[] = [];

  const tool = world.addTool("Timeline", "t", ICON, () => (open ? close() : show()));

  function range(): { min: number; max: number } {
    const first = recorder.firstDecade ?? 0;
    const last = recorder.lastDecade ?? 0;
    return { min: first * 10, max: last * 10 };
  }

  function sync(force = false): void {
    const { min, max } = range();
    slider.min = String(min);
    slider.max = String(max);
    if (!looking && pending === null) slider.value = String(max);
    const decades = recorder.count;
    const now = performance.now();
    if (force || (decades !== lastDecades && now - drawnAt > 400)) {
      lastDecades = decades;
      drawnAt = now;
      drawChart(min, max);
      placeTicks(min, max);
    }
    label();
  }

  function label(): void {
    const shown = looking ? shownYear : store.year;
    year.textContent = formatYear(shown);
    year.classList.toggle("past", looking);
    note.textContent = looking
      ? world.speed() > 0 ? `Looking at ${formatYear(shownYear)}. The world runs on.` : `Looking at ${formatYear(shownYear)}.`
      : "Showing the present.";
    back.disabled = !looking;
    play.textContent = replaying ? "Pause" : "Play";
    play.setAttribute("aria-pressed", String(replaying));
    slider.setAttribute("aria-valuetext", formatYear(Number(slider.value)));
  }

  function drawChart(min: number, max: number): void {
    const width = chart.clientWidth || 600;
    const height = chart.clientHeight || 28;
    if (chart.width !== width) chart.width = width;
    if (chart.height !== height) chart.height = height;
    const g = chart.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, width, height);
    const span = Math.max(10, max - min);
    const inset = 7;
    const x = (y: number) => inset + ((y - min) / span) * (width - 2 * inset);
    const stats = store.stats;
    let mostWars = 1;
    for (const s of stats) mostWars = Math.max(mostWars, s.wars);
    g.globalAlpha = 0.28;
    for (let i = 0; i < stats.length; i++) {
      const s = stats[i]!;
      g.fillStyle = AGE_BAND[Math.min(s.furthestAge, AGE_BAND.length - 1)]!;
      const x0 = Math.floor(x(s.year));
      g.fillRect(x0, 0, Math.ceil(x(stats[i + 1]?.year ?? max) - x0) + 1, height);
    }
    g.globalAlpha = 0.75;
    g.fillStyle = "#D2573F";
    for (const s of stats) {
      if (s.wars <= 0) continue;
      const h = Math.max(2, Math.round((s.wars / mostWars) * (height - 6)));
      g.fillRect(Math.floor(x(s.year)), height - h, Math.max(1, Math.ceil(((width - 2 * inset) / span) * 10)), h);
    }
    g.globalAlpha = 1;
  }

  function placeTicks(min: number, max: number): void {
    const events = store.events;
    for (; epochsSeen < events.length; epochsSeen++) {
      const event = events[epochsSeen]!;
      if (!event.epoch) continue;
      const el = make("span", { class: "tl-epoch", tabindex: "0", role: "img", "aria-label": `${formatYear(event.year)}: ${event.text}` });
      const showTip = () => {
        tip.textContent = `${formatYear(event.year)}: ${event.text}`;
        tip.hidden = false;
        tip.style.left = el.style.left;
      };
      el.addEventListener("mouseenter", showTip);
      el.addEventListener("focus", showTip);
      el.addEventListener("mouseleave", () => (tip.hidden = true));
      el.addEventListener("blur", () => (tip.hidden = true));
      el.addEventListener("click", () => lookAt(event.year));
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          lookAt(event.year);
        }
      });
      ticks.append(el);
      epochTicks.push({ year: event.year, el });
    }
    const span = Math.max(10, max - min);
    for (const t of epochTicks) t.el.style.left = `calc(7px + ${(Math.max(0, t.year - min) / span).toFixed(5)} * (100% - 14px))`;
  }

  function lookAt(target: number): void {
    const { min, max } = range();
    const clamped = Math.max(min, Math.min(max, Math.floor(target / 10) * 10));
    slider.value = String(clamped);
    pause();
    go(clamped);
  }

  /** Shows `target`, or the present at the right end. */
  function go(target: number): void {
    pending = target;
    requestAnimationFrame(flush);
  }

  function flush(): void {
    if (pending === null) return;
    const target = pending;
    pending = null;
    const { max } = range();
    if (target >= max) return returnToNow();
    const recorded = recorder.at(target);
    if (!recorded) return;
    if (!looking) {
      if (world.speed() > 0) world.setSpeed(0);
      looking = true;
    }
    shownYear = Math.floor(target / 10) * 10;
    world.showPast(viewOf(recorded, shownYear));
    label();
  }

  function returnToNow(): void {
    pause();
    pending = null;
    if (looking) {
      looking = false;
      world.showPast(null);
    }
    sync();
  }

  function pause(): void {
    replaying = false;
  }

  let replayAt = 0;
  let replayYear = 0;
  function step(time: number): void {
    if (!replaying) return;
    const { min, max } = range();
    replayYear += ((time - replayAt) / 1000) * REPLAY * 10;
    replayAt = time;
    if (replayYear >= max) {
      replaying = false;
      returnToNow();
      return;
    }
    const target = Math.floor(replayYear / 10) * 10;
    slider.value = String(Math.max(min, target));
    pending = target;
    flush();
    requestAnimationFrame(step);
  }

  play.addEventListener("click", () => {
    if (replaying) {
      replaying = false;
      label();
      return;
    }
    const { min } = range();
    if (world.speed() > 0) world.setSpeed(0);
    replayYear = looking ? shownYear : min;
    replayAt = performance.now();
    replaying = true;
    label();
    requestAnimationFrame(step);
  });
  back.addEventListener("click", returnToNow);
  mark.addEventListener("click", () => {
    marks = addMark(marks, looking ? shownYear : store.year, performance.now());
    markList.replaceChildren(make("option", { value: "" }, `${marks.length} marked`), ...marks.map((m) => make("option", { value: String(m.year) }, formatYear(m.year))));
    markList.hidden = false;
  });
  markList.addEventListener("change", () => {
    const value = markList.value;
    markList.value = "";
    if (value !== "") lookAt(Number(value));
  });
  slider.addEventListener("input", () => {
    pause();
    go(Number(slider.value));
  });
  slider.addEventListener("keydown", (event) => {
    const jump = event.key === "PageUp" ? 100 : event.key === "PageDown" ? -100 : 0;
    if (jump) {
      event.preventDefault();
      lookAt(Number(slider.value) + jump);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      lookAt(event.key === "Home" ? range().min : range().max);
    }
  });

  function show(): void {
    open = true;
    bar.hidden = false;
    tool.setAttribute("aria-pressed", "true");
    sync(true);
  }

  function close(): void {
    open = false;
    bar.hidden = true;
    tool.setAttribute("aria-pressed", "false");
    returnToNow();
  }

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !open || event.defaultPrevented) return;
      event.preventDefault();
      close();
    },
    true,
  );
  window.addEventListener("resize", () => open && sync(true));
  // Something else (a click in the log) went back to the present.
  new MutationObserver(() => {
    if (looking && !document.body.classList.contains("past")) {
      looking = false;
      pause();
      pending = null;
      sync();
    }
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });

  return {
    frame(changes, now) {
      if (changes) {
        for (const civ of changes.civs) dirtyCivs.add(civ.id);
        for (const settlement of changes.settlements) dirtySettlements.add(settlement.id);
      }
      const first = recorder.count === 0;
      const decade = decadeOf(now.year);
      if (first || decade > (recorder.lastDecade ?? decade)) {
        const civs = first ? store.civs.values() : [...dirtyCivs].map((id) => store.civs.get(id)).filter((c): c is Civ => !!c);
        const settlements = first
          ? store.settlements.values()
          : [...dirtySettlements].map((id) => store.settlements.get(id)).filter((s): s is Settlement => !!s);
        recorder.record(now.year, now.lands, civs, settlements);
        dirtyCivs.clear();
        dirtySettlements.clear();
      }
      if (open) sync();
    },
    key(key) {
      if (key !== "t") return false;
      if (open) close();
      else show();
      return true;
    },
  };
}
