import { LAND, type Changes, type HistoryEvent, type Lands, type Speed } from "../contract";
import type { Feature, View, World } from "../feature";
import { across } from "../map/round";
import { make } from "../ui/dom";
import { eventText } from "../ui/text";
import { whyLine } from "../ui/why";
import { formatYear } from "../year";
import { endedIn, endText, glideAt, involves, type Follow, type Ground, placeOf, remember, successorOf, type Spot } from "./alerts-follow";
import { type AlertSettings, counts, greatPowers, loadSettings, Moments, saveSettings, SHOW_MS } from "./alerts-logic";
import { badgeText, Tray } from "./alerts-tray";
import { CUE_GAP_MS, type Cue, battleInView, grownCities, loadChime, rumbles, playChime, playCue, saveChime, tolls } from "./alerts-chime";
import { battleSlowdown } from "./battle-slowmo-logic";
import "./alerts.css";

const BELL = "M9 2.5a4 4 0 0 0-4 4c0 4-1.5 5-1.5 5h11s-1.5-1-1.5-5a4 4 0 0 0-4-4zM7.5 14a1.5 1.5 0 0 0 3 0";
const GLIDE_MS = 600;
const DRAG_SLOP = 4;

const OPTIONS: { name: keyof AlertSettings; label: string }[] = [
  { name: "wars", label: "Wars between great powers" },
  { name: "collapses", label: "Collapses of realms" },
  { name: "disasters", label: "Disasters" },
  { name: "followed", label: "What I follow" },
  { name: "faiths", label: "New faiths" },
  { name: "moments", label: "Coronations, new realms, declarations of war" },
  { name: "big", label: "Any very big event" },
];

/** Pause on big moments, and follow a city, civ or family. */
export function setUp(world: World): Feature {
  const { store, map } = world;
  const settings = loadSettings();
  const moments = new Moments();
  let lands: Lands | null = null;
  let live = true;
  let resumeTo: Exclude<Speed, 0> | null = null;
  let hideTimer = 0;

  let follow: Follow | null = null;
  let released = false;
  let recent: HistoryEvent[] = [];
  let ended: { text: string; next: Follow | null } | null = null;
  let target: Spot | null = null;
  let glideId = 0;

  const ground: Ground = {
    civs: store.civs,
    settlements: store.settlements,
    persons: store.persons,
    holder: (region) => lands?.owner[region] ?? 0,
  };

  // ---- Big moments ----

  const bannerYear = make("span", { class: "label" });
  const bannerText = make("p", { class: "alert-text" });
  const showButton = make("button", { type: "button" }, "Show on the map");
  const continueButton = make("button", { type: "button", class: "primary" }, "Continue");
  const more = make("span", { class: "caption" });
  const bannerWhy = make("div", { class: "alert-why" });
  const banner = make("div", { class: "panel alert-banner", hidden: true }, bannerYear, bannerText, bannerWhy, make("div", { class: "alert-actions" }, showButton, continueButton, more));
  // The slot is always there, so a screen reader notices what appears in it.
  const slot = make("div", { class: "alert-slot", role: "status", "aria-live": "polite" }, banner);
  document.body.append(slot);

  const hideBanner = (resume: boolean): void => {
    clearTimeout(hideTimer);
    const shown = moments.dismiss();
    banner.hidden = true;
    if (resume && resumeTo !== null && world.speed() === 0) world.setSpeed(resumeTo);
    resumeTo = null;
    if (shown) pump();
  };

  // 1020: a chime for each moment shown, made only once the watcher has turned it up.
  let chime = loadChime();
  let audio: AudioContext | null = null;
  let chimed = 0;
  let lastCue = -Infinity;
  const sound = (cue: Cue): void => {
    const now = performance.now();
    // Fast speeds would ring all the time, so cues play only while watching slowly.
    if (chime <= 0 || now - lastCue < CUE_GAP_MS || Math.abs(world.speed()) > 5) return;
    lastCue = now;
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    playCue(audio, cue, chime);
  };
  const ring = (id: number): void => {
    if (id === chimed) return;
    chimed = id;
    sound("chime");
  };
  // 1019: a quiet tick for pressed buttons, with the cues and never in the way of them.
  document.addEventListener("click", (event) => {
    if (chime <= 0 || !(event.target instanceof Element) || !event.target.closest("button")) return;
    if (performance.now() - lastCue < CUE_GAP_MS) return;
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    playCue(audio, "click", chime);
  });
  // 1018 and 1024: what the other cues listen for.
  let age = store.furthestAge;
  let sick = 0;
  const rulers = new Map<number, number>();
  const sizes = new Map<number, number>();

  const pump = (): void => {
    const shown = moments.next(performance.now(), live, settings.pause, world.store.year);
    if (!shown) {
      more.textContent = "";
      return;
    }
    ring(shown.event.id);
    bannerYear.textContent = formatYear(shown.event.year);
    bannerText.replaceChildren(eventText(shown.event.text));
    bannerWhy.replaceChildren(...[whyLine(shown.event, store, (earlier) => world.showEvent(earlier))].filter((line) => line !== null));
    more.textContent = moments.waiting > 0 ? `${moments.waiting} more waiting` : "";
    banner.hidden = false;
    banner.classList.toggle("waiting", shown.pause);
    const speed = world.speed();
    if (shown.pause && speed !== 0) {
      resumeTo = speed;
      world.setSpeed(0);
      return;
    }
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => hideBanner(false), SHOW_MS);
  };

  showButton.addEventListener("click", () => {
    const shown = moments.current;
    if (shown) world.showEvent(shown.event);
  });
  continueButton.addEventListener("click", () => hideBanner(true));
  // Space and the speed buttons take over, so the banner only steps aside.
  window.addEventListener("keydown", (event) => {
    if (event.code === "Space" && !(event.target instanceof HTMLInputElement) && moments.current) hideBanner(false);
  });
  for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-speed]")) {
    button.addEventListener("click", () => {
      if (resumeTo !== null) hideBanner(false);
    });
  }

  // ---- Settings ----

  const popover = make("div", { class: "panel alert-settings", role: "group", "aria-label": "Alerts", hidden: true });
  const tool = world.addTool("Alerts", "a", BELL, () => togglePopover());
  const checkbox = (name: keyof AlertSettings, label: string): HTMLElement => {
    const input = make("input", { type: "checkbox" });
    input.checked = settings[name];
    input.addEventListener("change", () => {
      settings[name] = input.checked;
      saveSettings(settings);
    });
    return make("label", { class: "alert-option" }, input, label);
  };
  // 0910: the alerts so far, with an unread count on the bell.
  const tray = new Tray();
  const badge = make("span", { class: "alert-badge", "aria-hidden": "true", hidden: true });
  tool.append(badge);
  const trayList = make("ol", { class: "alert-tray", "aria-label": "Recent alerts" });
  const trayEmpty = make("p", { class: "alert-tray-empty" }, "No alerts yet.");
  const showBadge = (): void => {
    badge.textContent = badgeText(tray.unread);
    badge.hidden = tray.unread === 0;
    tool.setAttribute("aria-label", tray.unread ? `Alerts, ${tray.unread} new` : "Alerts");
  };
  const fillTray = (): void => {
    trayEmpty.hidden = tray.items.length > 0;
    trayList.replaceChildren(
      ...tray.items.map((event) => {
        const open = make("button", { type: "button" }, make("span", { class: "year" }, formatYear(event.year)), eventText(event.text));
        open.addEventListener("click", () => {
          togglePopover(false);
          world.showEvent(event);
        });
        return make("li", {}, open);
      }),
    );
  };
  const chimeSlider = make("input", { type: "range", min: "0", max: "100", step: "5", "aria-label": "Sound cues volume" }) as HTMLInputElement;
  chimeSlider.value = String(Math.round(chime * 100));
  chimeSlider.addEventListener("change", () => {
    chime = Number(chimeSlider.value) / 100;
    saveChime(chime);
    if (chime > 0) {
      // A sample, which also lets the browser start sound after this touch.
      audio ??= new AudioContext();
      void audio.resume();
      playChime(audio, chime);
    }
  });
  popover.append(
    make("span", { class: "label" }, "Recent alerts"),
    trayEmpty,
    trayList,
    checkbox("pause", "Pause on big moments"),
    make("span", { class: "label" }, "Also tell me about"),
    ...OPTIONS.map((option) => checkbox(option.name, option.label)),
    make("label", { class: "alert-option alert-chime" }, make("span", {}, "Sound cues"), chimeSlider),
  );
  document.body.append(popover);

  function togglePopover(open = popover.hidden): void {
    popover.hidden = !open;
    tool.setAttribute("aria-pressed", String(open));
    if (!open) return;
    fillTray();
    tray.read();
    showBadge();
    const at = tool.getBoundingClientRect();
    popover.style.top = `${at.bottom + 8}px`;
    popover.style.right = `${Math.max(8, window.innerWidth - at.right)}px`;
  }
  popover.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      togglePopover(false);
      tool.focus();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!popover.hidden && event.target instanceof Node && !popover.contains(event.target) && !tool.contains(event.target)) togglePopover(false);
  });

  // ---- Following ----

  const followName = make("strong", { class: "follow-name" });
  const back = make("button", { type: "button", class: "follow-back", hidden: true }, "Back to it");
  const stopButton = make("button", { type: "button", class: "close", "aria-label": "Stop following" }, "×");
  const endNote = make("div", { class: "follow-end", role: "status" });
  const list = make("ol", { class: "follow-events", "aria-label": "Latest about it" });
  const chip = make(
    "section",
    { class: "panel follow-chip", "aria-label": "Following", hidden: true },
    make("div", { class: "follow-head" }, make("span", { class: "label" }, "Following"), followName, back, stopButton),
    endNote,
    list,
  );
  document.querySelector(".world-box")?.after(chip);

  const render = (): void => {
    chip.hidden = follow === null;
    if (!follow) return;
    followName.textContent = follow.name;
    back.hidden = !released || ended !== null;
    endNote.replaceChildren();
    if (ended) {
      const next = ended.next;
      endNote.append(make("p", {}, ended.text));
      if (next) {
        const accept = make("button", { type: "button" }, `Follow ${next.name}`);
        accept.addEventListener("click", () => start(next));
        endNote.append(accept);
      }
    }
    list.replaceChildren(
      ...recent.map((event) => {
        const button = make("button", { type: "button" }, make("span", { class: "year" }, formatYear(event.year)), eventText(event.text));
        button.addEventListener("click", () => world.showEvent(event));
        return make("li", {}, button, whyLine(event, store, (earlier) => world.showEvent(earlier)));
      }),
    );
    refreshButtons();
  };

  const reduced = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** Glides there in whole cells, or jumps. */
  const goTo = (spot: Spot): void => {
    const id = ++glideId;
    if (reduced()) {
      map.centerOn(spot.x, spot.y);
      return;
    }
    const from = { ...map.camera.center };
    // The short way, even if that leads across the edge of the map.
    const goal = { x: from.x + across(from.x, spot.x, map.camera.map.width), y: spot.y };
    let began = -1;
    map.animate((now) => {
      if (id !== glideId) return false;
      if (began < 0) began = now;
      const t = Math.min(1, (now - began) / GLIDE_MS);
      const at = glideAt(from, goal, t);
      map.centerOn(at.x, at.y);
      return t < 1;
    });
  };

  const keepUp = (): void => {
    if (!follow || released || ended) return;
    const spot = placeOf(follow, ground);
    if (!spot || (target && target.x === spot.x && target.y === spot.y)) return;
    target = spot;
    goTo(spot);
  };

  function start(next: Follow): void {
    follow = next;
    released = false;
    ended = null;
    target = null;
    recent = remember([], store.events, next);
    render();
    if (live) keepUp();
  }

  const stop = (): void => {
    follow = null;
    ended = null;
    glideId++;
    render();
  };

  const letGo = (): void => {
    if (!follow || released) return;
    released = true;
    glideId++;
    render();
  };

  stopButton.addEventListener("click", stop);
  back.addEventListener("click", () => {
    released = false;
    target = null;
    render();
    keepUp();
  });

  // The camera lets go when the user drags the map or uses the wheel.
  let pressedAt: Spot | null = null;
  const onMap = (event: Event): boolean => event.target instanceof Element && event.target.closest("#map") !== null;
  window.addEventListener("pointerdown", (event) => {
    pressedAt = onMap(event) && event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
  });
  window.addEventListener("pointermove", (event) => {
    if (pressedAt && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) >= DRAG_SLOP) {
      pressedAt = null;
      letGo();
    }
  });
  window.addEventListener("pointerup", () => (pressedAt = null));
  window.addEventListener("wheel", (event) => onMap(event) && letGo(), { passive: true });

  window.addEventListener("follow", (event) => {
    const detail = (event as CustomEvent<{ kind: string; name: string; civ: number }>).detail;
    if (detail?.kind === "house") start({ kind: "house", name: detail.name, civ: detail.civ });
    else if (detail?.kind === "civ") start({ kind: "civ", id: detail.civ, name: detail.name });
  });

  // ---- The Follow button in open panels ----

  let lastCiv = 0;
  let lastCity = 0;
  const openCiv = world.openCiv.bind(world);
  world.openCiv = (id) => {
    lastCiv = id;
    openCiv(id);
  };
  const openCity = world.openCity;
  world.openCity = (id) => {
    lastCity = id;
    openCity(id);
  };

  const sameFollow = (a: Follow | null, b: Follow | null): boolean => a?.kind === b?.kind && a?.name === b?.name;

  /** What the open panel shows, from the panel itself when the wrappers were not used. */
  const shownIn = (panel: HTMLElement): Follow | null => {
    if (panel.id === "civ-panel") {
      const name = panel.querySelector("#civ-name")?.textContent ?? "";
      const civs = [...store.civs.values()].filter((civ) => civ.name === name);
      const civ = civs.find((one) => one.id === lastCiv) ?? civs[0];
      return civ ? { kind: "civ", id: civ.id, name: civ.name } : null;
    }
    if (!panel.id.includes("city")) return null;
    const name = panel.querySelector("h2")?.textContent ?? "";
    const known = store.settlements.get(lastCity);
    const city = known?.name === name ? known : [...store.settlements.values()].reverse().find((one) => one.name === name);
    return city ? { kind: "city", id: city.id, name: city.name } : null;
  };

  const buttons = new Map<HTMLElement, HTMLButtonElement>();
  function refreshButtons(): void {
    for (const [panel, button] of buttons) {
      if (panel.hidden) continue;
      const shown = shownIn(panel);
      button.hidden = shown === null;
      const on = sameFollow(shown, follow);
      button.setAttribute("aria-pressed", String(on));
      button.textContent = on ? "Following" : "Follow";
    }
  }
  const watch = (panel: HTMLElement): void => {
    if (buttons.has(panel) || (panel.id !== "civ-panel" && !panel.id.includes("city"))) return;
    const button = make("button", { type: "button", class: "follow-button", "aria-pressed": "false" }, "Follow");
    button.addEventListener("click", () => {
      const shown = shownIn(panel);
      if (shown) start(shown);
    });
    const header = panel.querySelector("header");
    header?.insertBefore(button, header.querySelector(".close"));
    buttons.set(panel, button);
    new MutationObserver(refreshButtons).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    refreshButtons();
  };
  const findPanels = (): void => document.querySelectorAll<HTMLElement>("#civ-panel, .side-panel").forEach(watch);
  findPanels();
  new MutationObserver(findPanels).observe(document.body, { childList: true });

  // ---- Frames ----

  const checkEnd = (): void => {
    if (!follow || ended) return;
    const when = endedIn(follow, ground);
    if (when === null) return;
    ended = { text: endText(follow, when), next: successorOf(follow, ground) };
    glideId++;
    render();
  };

  return {
    frame(changes: Changes | null, view: View): void {
      lands = view.lands;
      live = view.live;
      if (changes) {
        const powers = changes.events.length > 0 ? greatPowers(store.realms()) : new Set<number>();
        // After a skip the report tells the news, and a loading game brings only old ones.
        for (const event of world.god.skipping ? [] : changes.events) {
          const about = follow !== null && involves(follow, event);
          if (counts(event, settings, { greatPowers: powers, aboutFollowed: about, moment: store.story.moments.has(event.id) })) {
            moments.push(event);
            tray.add(event);
            if (popover.hidden) showBadge();
            else fillTray();
          }
        }
        if (follow && changes.events.length > 0) {
          recent = remember(recent, changes.events, follow);
          render();
        }
        const grown = grownCities(changes.settlements, sizes);
        if (live && !world.god.skipping) {
          let struck = 0;
          for (let r = 1; r < view.lands.state.length; r++) if ((view.lands.state[r]! & LAND.plague) !== 0) struck++;
          const spread = tolls(sick, struck);
          sick = struck;
          if (store.furthestAge > age) sound("fanfare");
          else if (spread) sound("toll");
          else if (rumbles(changes.events)) sound("rumble");
          else if (changes.events.some((e) => e.type === 0 && e.major && e.civs.length >= 2 && e.civs.every((c) => powers.has(c)))) sound("horn");
          else {
            for (const civ of store.realms().slice(0, 5)) {
              const before = rulers.get(civ.id);
              if (before !== undefined && civ.ruler !== 0 && before !== civ.ruler) {
                sound("bells");
                break;
              }
            }
            // 1017: battle sounds when the camera is close on a battle.
            const spots = changes.battles.flatMap((b) => {
              const place = world.info.regions[b.region - 1];
              return place ? [world.map.toPage(place.x, place.y)] : [];
            });
            if (battleInView(spots, world.map.camera.scale, window.innerWidth, window.innerHeight, battleSlowdown)) sound("clash");
            else if (grown.length > 0) sound("grow");
          }
        }
        age = store.furthestAge;
        for (const civ of store.realms().slice(0, 5)) rulers.set(civ.id, civ.ruler);
      }
      checkEnd();
      if (!live) return;
      keepUp();
      pump();
    },
    draw(view: View): void {
      live = view.live;
      if (live) pump();
    },
    key(key: string): boolean {
      if (key !== "a") return false;
      togglePopover();
      return true;
    },
  };
}
