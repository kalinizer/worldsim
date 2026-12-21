import type { Changes, HistoryEvent } from "../contract";
import type { Feature, View, World } from "../feature";
import { across } from "../map/round";
import { make, refill } from "../ui/dom";
import { plainText } from "../ui/text";
import { centuryOf, formatCentury, formatYear } from "../year";
import {
  addMark,
  ageCard,
  Chapters,
  FLY_GAP_MS,
  flightTarget,
  loadMarks,
  loadSeen,
  loadStory,
  MARK_LIMIT,
  nearestRegion,
  removeMark,
  saveMarks,
  saveSeen,
  saveStory,
  type Card,
  type Mark,
  type Seen,
} from "./story-logic";
import { WatchClock, watchedText } from "./watch-clock";
import { stampText } from "./stamp";
import { RECORD_SECONDS, videoName, videoType } from "./record-logic";
import { seedsText } from "../seed";
import { CONTRACT_VERSION } from "../contract";
import "./story.css";

const ICON = "M3 3.5h4.5A2 2 0 0 1 9 4.3a2 2 0 0 1 1.5-.8H15v10.5h-4.5A2 2 0 0 0 9 14.8a2 2 0 0 0-1.5-.8H3zM9 4.3v10.5";
const CARD_MS = 4500;
const FLIGHT_MS = 900;
/** After the viewer moves the map, flights wait this long. */
const HANDS_OFF_MS = 15_000;
const SAVER_SPEED = 5;
const SLOP = 12;
const REFRESH_MS = 1000;

/** Title cards, chapter names, a camera that can follow the story, bookmarks, photo mode and a screensaver. */
export function setUp(world: World): Feature {
  const { store, map, info } = world;
  const seed = info.seed;
  const settings = loadStory();
  const chapters = new Chapters();
  const regions = new Map(info.regions.map((region) => [region.id, region]));
  const civName = (id: number): string => store.civs.get(id)?.name ?? "an unknown realm";
  let marks = loadMarks(seed);
  let seen: Seen | null = loadSeen(seed);
  let age = store.furthestAge;
  let open = false;
  let live = true;
  let flightId = 0;
  let lastFlight = -1e9;
  let touched = -1e9;
  let cardTimer = 0;
  let listed = -1;
  let listedAt = -1e9;

  for (const event of store.events) chapters.add(event);

  const reduced = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- Title cards ----

  const cardTitle = make("p", { class: "story-title" });
  const cardLine = make("p", { class: "story-line" });
  const card = make("div", { class: "panel story-card", hidden: true }, cardTitle, cardLine);
  // The slot is always there, so a screen reader notices what appears in it.
  const slot = make("div", { class: "story-slot", role: "status", "aria-live": "polite" }, card);
  document.body.append(slot);

  function showCard(content: Card): void {
    cardTitle.textContent = content.title;
    cardLine.textContent = content.line;
    card.hidden = false;
    clearTimeout(cardTimer);
    cardTimer = window.setTimeout(() => {
      card.hidden = true;
    }, CARD_MS);
  }

  // ---- The camera ----

  const glideTo = (x: number, y: number): void => {
    const id = ++flightId;
    if (reduced()) {
      map.centerOn(x, y);
      return;
    }
    const from = { ...map.camera.center };
    const goal = { x: from.x + across(from.x, x, map.camera.map.width), y };
    let began = -1;
    map.animate((now) => {
      if (id !== flightId) return false;
      if (began < 0) began = now;
      const t = Math.min(1, (now - began) / FLIGHT_MS);
      const ease = t * t * (3 - 2 * t);
      map.centerOn(from.x + (goal.x - from.x) * ease, from.y + (goal.y - from.y) * ease);
      return t < 1;
    });
  };

  const onMap = (event: Event): boolean => event.target instanceof Element && event.target.closest("#map") !== null;
  window.addEventListener("pointerdown", (event) => onMap(event) && ((touched = performance.now()), flightId++), { passive: true });
  window.addEventListener("wheel", (event) => onMap(event) && ((touched = performance.now()), flightId++), { passive: true });

  function flyTo(event: HistoryEvent): void {
    const spot = regions.get(event.region);
    if (!spot) return;
    lastFlight = performance.now();
    glideTo(spot.x, spot.y);
  }

  const zoomTo = (zoom: number): void => {
    for (let i = 0; i < 4 && map.camera.zoom < zoom && map.camera.step(1); i++);
    for (let i = 0; i < 4 && map.camera.zoom > zoom && map.camera.step(-1); i++);
  };

  // ---- What was watched last ----

  function remember(next: Seen): void {
    seen = next;
    saveSeen(seed, next);
    renderSeen();
  }

  const showEvent = world.showEvent.bind(world);
  world.showEvent = (event) => {
    remember({ kind: "event", id: event.id, text: plainText(event.text) });
    showEvent(event);
  };

  const back = make("button", { type: "button", class: "story-wide" });
  const backNote = make("p", { class: "caption" });
  back.addEventListener("click", () => {
    if (!seen) return;
    if (seen.kind === "event") {
      const event = store.event(seen.id);
      if (event) world.showEvent(event);
    } else {
      glideTo(seen.x, seen.y);
      zoomTo(seen.zoom);
    }
  });

  function renderSeen(): void {
    const event = seen?.kind === "event" ? store.event(seen.id) : undefined;
    back.hidden = seen === null;
    back.disabled = seen?.kind === "event" && !event;
    back.textContent = seen ? `Back to: ${seen.text}` : "";
    backNote.textContent = seen?.kind === "event" && !event ? "The world has not got that far yet." : "";
  }

  // ---- Bookmarks ----

  const nameInput = make("input", { type: "text", class: "story-name", maxlength: "40", "aria-label": "Name for the bookmark", placeholder: "Name (optional)", autocomplete: "off" });
  const addButton = make("button", { type: "button" }, "Bookmark this view");
  const markList = make("ul", { class: "story-marks", "aria-label": "Bookmarks" });

  const keepMarks = (next: Mark[]): void => {
    marks = next;
    saveMarks(seed, marks);
    renderMarks();
  };

  addButton.addEventListener("click", () => {
    const { x, y } = map.camera.center;
    const wrapped = ((x % info.width) + info.width) % info.width;
    const near = nearestRegion(info.regions, wrapped, y, info.width);
    keepMarks(addMark(marks, nameInput.value || near?.name || "", wrapped, y, map.camera.zoom));
    nameInput.value = "";
  });
  nameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") addButton.click();
  });

  function renderMarks(): void {
    addButton.disabled = marks.length >= MARK_LIMIT;
    refill(
      markList,
      ...marks.map((mark) => {
        const go = make("button", { type: "button", class: "story-go", "data-key": `go${mark.id}` }, mark.name);
        go.addEventListener("click", () => {
          remember({ kind: "spot", x: mark.x, y: mark.y, zoom: mark.zoom, text: mark.name });
          glideTo(mark.x, mark.y);
          zoomTo(mark.zoom);
        });
        const drop = make("button", { type: "button", class: "story-drop", "aria-label": `Remove bookmark ${mark.name}`, "data-key": `drop${mark.id}` }, "×");
        drop.addEventListener("click", () => keepMarks(removeMark(marks, mark.id)));
        return make("li", {}, go, drop);
      }),
    );
  }

  // ---- Chapters ----

  const chapterList = make("ol", { class: "story-chapters", "aria-label": "Chapters" });

  const chapterKey = (): number => chapters.centuries().length * 100_000 + store.events.length;

  function renderChapters(): void {
    const now = centuryOf(store.year);
    // Newest first: that is the one the viewer is living in.
    const done = chapters.centuries().filter((c) => c <= now).reverse();
    listed = chapterKey();
    listedAt = performance.now();
    refill(
      chapterList,
      ...done.map((c) => {
        const chapter = chapters.get(c, civName);
        return make("li", {}, make("strong", {}, chapter.title), make("span", { class: "caption" }, `${formatCentury(c)}${c === now ? ", so far" : ""}. ${chapter.subtitle}`.trim()));
      }),
    );
    if (done.length === 0) chapterList.replaceChildren(make("li", { class: "caption" }, "No century has a name until something happens in it."));
  }

  // ---- Photo mode and the screensaver ----

  const caption = make("p", { class: "story-caption" });
  const leave = make("button", { type: "button", class: "story-leave" }, "Leave photo mode");
  // 0077: the map as a picture, with the realms' colors or the bare land.
  const save = (borders: boolean) => async (): Promise<void> => {
    const raw = await world.map.picture(borders);
    if (!raw) return;
    // 0969: a small stamp in the corner says which world, year and version the picture shows.
    const blob = await stamp(raw, stampText([placeInView(), info.name].filter(Boolean).join(", "), store.year, seedsText(info.seed, info.settings?.history), CONTRACT_VERSION));
    const url = URL.createObjectURL(blob);
    const link = make("a", { href: url, download: `${info.name} ${formatYear(store.year)}${borders ? "" : " land"}.png` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const shot = make("button", { type: "button", class: "story-leave story-shot" }, "Save picture");
  const bare = make("button", { type: "button", class: "story-leave story-shot" }, "Save without borders");
  shot.addEventListener("click", () => void save(true)());
  bare.addEventListener("click", () => void save(false)());
  // 0884: a short video of the map as history runs, saved as a file.
  const record = make("button", { type: "button", class: "story-leave story-shot" }, "Record video");
  record.addEventListener("click", () => {
    const canvas = document.getElementById("map") as HTMLCanvasElement | null;
    const type = typeof MediaRecorder === "undefined" ? null : videoType((t) => MediaRecorder.isTypeSupported(t));
    if (!canvas || !type || !canvas.captureStream) {
      record.textContent = "Video not supported here";
      return;
    }
    const from = formatYear(store.year);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type });
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, { type }));
      make("a", { href: url, download: videoName(info.name, from, formatYear(store.year), type) }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      record.disabled = false;
      record.textContent = "Record video";
    };
    recorder.start();
    record.disabled = true;
    record.textContent = `Recording ${RECORD_SECONDS} seconds`;
    setTimeout(() => recorder.stop(), RECORD_SECONDS * 1000);
  });
  const bar = make("div", { class: "story-bar", hidden: true }, caption, shot, bare, record, leave);
  document.body.append(bar);

  let photo = false;
  let saver = false;
  let resumeTo: 0 | 1 | 5 | 25 | null = null;
  let wake: { release(): Promise<void> } | null = null;
  let start: { x: number; y: number } | null = null;
  let helper = 0;

  // 0015: in a long run the screensaver also says how long the world has been watched.
  const clock = new WatchClock(performance.now(), !document.hidden);
  document.addEventListener("visibilitychange", () => clock.seen(performance.now(), !document.hidden));
  // 0905: the caption names the land at the middle of the view, when it is land.
  const placeInView = (): string => {
    const b = world.map.camera.bounds;
    const x = ((Math.floor((b.left + b.right) / 2) % info.width) + info.width) % info.width;
    const y = Math.min(info.height - 1, Math.max(0, Math.floor((b.top + b.bottom) / 2)));
    const region = world.cells.cellRegion[y * info.width + x] ?? 0;
    return region ? (info.regions[region - 1]?.name ?? "") : "";
  };
  const setCaption = (): void => {
    const watched = saver ? ` · watched ${watchedText(clock.ms(performance.now()))}` : "";
    const place = placeInView();
    caption.textContent = `${place ? `${place}, ` : ""}${info.name}, ${formatYear(store.year)}${watched}`;
  };

  function setPhoto(on: boolean, asSaver = false): void {
    if (on === photo && asSaver === saver) return;
    photo = on;
    saver = on && asSaver;
    document.body.classList.toggle("photo", photo);
    document.body.classList.toggle("saver", saver);
    bar.hidden = !photo;
    leave.textContent = saver ? "Leave screensaver" : "Leave photo mode";
    shot.hidden = bare.hidden = saver;
    photoButton.setAttribute("aria-pressed", String(photo && !saver));
    saverButton.setAttribute("aria-pressed", String(saver));
    setCaption();
    if (photo) {
      start = null;
      leave.focus({ preventScroll: true });
    } else {
      tool.focus({ preventScroll: true });
    }
    if (saver) beginSaver();
    else endSaver();
  }

  function beginSaver(): void {
    if (world.speed() === 0) {
      resumeTo = 0;
      world.setSpeed(SAVER_SPEED);
    }
    // A big moment would stop the sim and wait for a click, and nobody is there to click.
    helper = window.setInterval(() => {
      if (world.speed() === 0) document.querySelector<HTMLButtonElement>(".alert-banner:not([hidden]) .primary")?.click();
    }, 1000);
    navigator.wakeLock?.request("screen").then(
      (lock) => (wake = lock),
      () => {},
    );
  }

  function endSaver(): void {
    clearInterval(helper);
    if (resumeTo !== null && world.speed() === SAVER_SPEED) world.setSpeed(resumeTo);
    resumeTo = null;
    void wake?.release();
    wake = null;
  }

  leave.addEventListener("click", () => setPhoto(false));
  window.addEventListener("keydown", (event) => {
    if (photo && !saver && event.key === "Escape") setPhoto(false);
    // Any key but a modifier ends the screensaver, and is not used for anything else.
    else if (saver && !["Shift", "Control", "Alt", "Meta"].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      setPhoto(false);
    }
  }, true);
  window.addEventListener("pointermove", (event) => {
    if (!saver) return;
    start ??= { x: event.clientX, y: event.clientY };
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLOP) setPhoto(false);
  });
  window.addEventListener("pointerdown", () => saver && setPhoto(false));
  document.addEventListener("visibilitychange", () => {
    if (saver && document.visibilityState === "visible") navigator.wakeLock?.request("screen").then((lock) => (wake = lock), () => {});
  });

  // ---- The panel ----

  const { panel, body } = world.panels.make("story-panel", "Story and places");
  const tool = world.addTool("Story and places", "y", ICON, () => (open ? world.panels.close() : show()));

  const option = (label: string, name: "cards" | "fly", note: string): HTMLElement => {
    const input = make("input", { type: "checkbox" });
    input.checked = settings[name];
    input.addEventListener("change", () => {
      settings[name] = input.checked;
      saveStory(settings);
    });
    return make("label", { class: "story-option" }, input, make("span", {}, label, make("span", { class: "caption" }, note)));
  };

  const photoButton = make("button", { type: "button", "aria-pressed": "false" }, "Photo mode");
  photoButton.append(make("kbd", {}, "F"));
  const saverButton = make("button", { type: "button", "aria-pressed": "false" }, "Screensaver");
  photoButton.addEventListener("click", () => setPhoto(true));
  saverButton.addEventListener("click", () => setPhoto(true, true));

  const group = (title: string, ...kids: Node[]): HTMLElement => make("section", { class: "story-group" }, make("h3", { class: "label" }, title), ...kids);
  body.append(
    group(
      "While you watch",
      option("Title cards", "cards", "A card as each age begins. Chapter covers are in The story so far (K)."),
      option("Fly to big moments", "fly", "The camera goes to world firsts and big events by itself. Off until you turn it on. It leaves you alone after you move the map."),
    ),
    group("Look without the clutter", make("div", { class: "story-row" }, photoButton, saverButton), make("p", { class: "caption" }, "Photo mode hides every panel. The screensaver does too, keeps the world running and flies to big moments. Any key or mouse move ends it.")),
    group("Places", make("div", { class: "story-row" }, nameInput, addButton), markList, back, backNote),
    group("Chapters", chapterList),
  );

  function show(): void {
    open = true;
    tool.setAttribute("aria-pressed", "true");
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
    renderMarks();
    renderSeen();
    renderChapters();
    body.focus();
  }

  renderSeen();

  return {
    frame(changes: Changes | null, view: View): void {
      live = view.live;
      if (!changes) return;
      for (const event of changes.events) chapters.add(event);
      const quiet = world.god.skipping;
      if (store.furthestAge > age) {
        const first = changes.civs.find((civ) => civ.age === store.furthestAge && civ.stage > 0);
        age = store.furthestAge;
        if (settings.cards && !quiet && live) showCard(ageCard(age, first?.name ?? null, store.year));
      }
      // Chapter covers come from the core's story layer now (saga.ts).
      if (photo) setCaption();
      if (open && performance.now() - listedAt > REFRESH_MS && listed !== chapterKey()) renderChapters();
      const idle = performance.now() - touched > HANDS_OFF_MS;
      if ((settings.fly || saver) && !quiet && live && idle && performance.now() - lastFlight > FLY_GAP_MS) {
        const target = flightTarget(changes.events);
        if (target) flyTo(target);
      }
    },
    key(key: string): boolean {
      if (key === "y") {
        if (open) world.panels.close();
        else show();
        return true;
      }
      if (key === "f") {
        setPhoto(!photo);
        return true;
      }
      return false;
    },
  };
}

/** Draws the stamp text in the bottom right corner of a picture, on a dark band. */
async function stamp(picture: Blob, text: string): Promise<Blob> {
  try {
    const image = await createImageBitmap(picture);
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const g = canvas.getContext("2d");
    if (!g) return picture;
    g.drawImage(image, 0, 0);
    const size = Math.max(11, Math.round(image.height / 60));
    g.font = `${size}px "Instrument Sans", system-ui, sans-serif`;
    const width = g.measureText(text).width;
    const pad = Math.round(size * 0.6);
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue("--canvas").trim() || "#11100e";
    g.globalAlpha = 0.7;
    g.fillStyle = ink;
    g.fillRect(image.width - width - pad * 2, image.height - size - pad * 2, width + pad * 2, size + pad * 2);
    g.globalAlpha = 1;
    g.fillStyle = css.getPropertyValue("--text-secondary").trim() || "#b3ac9f";
    g.textBaseline = "bottom";
    g.fillText(text, image.width - width - pad, image.height - pad);
    return await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob ?? picture), "image/png"));
  } catch {
    return picture;
  }
}
