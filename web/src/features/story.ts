import type { Changes, HistoryEvent } from "../contract";
import type { Feature, View, World } from "../feature";
import { across } from "../map/round";
import { make, refill } from "../ui/dom";
import { plainText } from "../ui/text";
import { centuryOf, formatCentury, formatYear } from "../year";
import {
  chapterView,
  chaptersOf,
  currentChapter,
  originalOf,
  showChapter,
  stepChapter,
  type ChapterSource,
  type StoryCard,
  type StoryEvent,
} from "./story-cards";
import {
  addMark,
  ageCard,
  Chapters,
  chapterCard,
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
import "./story.css";

const ICON = "M3 3.5h4.5A2 2 0 0 1 9 4.3a2 2 0 0 1 1.5-.8H15v10.5h-4.5A2 2 0 0 0 9 14.8a2 2 0 0 0-1.5-.8H3zM9 4.3v10.5";
const CARD_MS = 4500;
const FLIGHT_MS = 900;
/** After the viewer moves the map, flights wait this long. */
const HANDS_OFF_MS = 15_000;
const SAVER_SPEED = 5;
const SLOP = 12;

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
  let century = centuryOf(store.year);
  let open = false;
  let live = true;
  let flightId = 0;
  let lastFlight = -1e9;
  let touched = -1e9;
  let cardTimer = 0;
  let cardKind: "age" | "chapter" | "" = "";

  for (const event of store.events) chapters.add(event);

  const reduced = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- Title cards ----

  const cardTitle = make("p", { class: "story-title" });
  const cardLine = make("p", { class: "story-line" });
  const card = make("div", { class: "panel story-card", hidden: true }, cardTitle, cardLine);
  // The slot is always there, so a screen reader notices what appears in it.
  const slot = make("div", { class: "story-slot", role: "status", "aria-live": "polite" }, card);
  document.body.append(slot);

  function showCard(content: Card, kind: "age" | "chapter"): void {
    cardTitle.textContent = content.title;
    cardLine.textContent = content.line;
    card.hidden = false;
    cardKind = kind;
    clearTimeout(cardTimer);
    cardTimer = window.setTimeout(() => {
      card.hidden = true;
      cardKind = "";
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
  // The year the world is at picks the chapter; the pager lets the watcher read any century written so far.

  const chapter = chapterView();
  const pagerStatus = make("p", { class: "caption story-chapter-now", "aria-live": "polite" });
  const prevButton = make("button", { type: "button", class: "story-page" }, "‹ Previous chapter");
  const nextButton = make("button", { type: "button", class: "story-page" }, "Next chapter ›");
  const chapterPager = make("div", { class: "story-pager" }, prevButton, pagerStatus, nextButton);
  const chapterBox = make("div", { class: "story-chapters" }, chapter.host, chapterPager);
  let cards: StoryCard[] = [];
  /** A century the watcher paged to, or null while the card follows the year. */
  let chosenCentury: number | null = null;
  let shownCard: StoryCard | null = null;
  let cardDrawn = "";
  let seenEvents = -1;
  let seenStats = -1;
  let seenCivs = -1;
  let seenCentury = Number.NaN;

  const chapterSource = (): ChapterSource => ({ events: store.events, stats: store.stats, year: store.year, civs: store.civs });

  /** The card to show: the paged-to century, or the one the year is in. */
  const pickedCard = (): StoryCard | null => {
    if (chosenCentury !== null) {
      const chosen = cards.find((card) => card.century === chosenCentury);
      if (chosen) return chosen;
    }
    return currentChapter(cards, store.year);
  };

  function renderChapters(): void {
    cards = chaptersOf(chapterSource());
    seenEvents = store.events.length;
    seenStats = store.stats.length;
    seenCivs = store.civs.size;
    seenCentury = centuryOf(store.year);
    if (chosenCentury !== null && !cards.some((one) => one.century === chosenCentury)) chosenCentury = null;
    const card = pickedCard();
    shownCard = card;
    cardDrawn = showChapter(chapter, card, store.year, store.civs, cardDrawn, openKeyEvent);
    const at = card ? cards.findIndex((one) => one.century === card.century) : -1;
    pagerStatus.textContent = card ? `${formatCentury(card.century)} · chapter ${at + 1} of ${cards.length}${chosenCentury !== null ? " · paged back" : ""}` : "";
    prevButton.disabled = cards.length < 2;
    nextButton.disabled = cards.length < 2;
  }

  function page(by: number): void {
    const card = stepChapter(cards, shownCard, by);
    if (!card) return;
    // Going back to the living chapter lets the card follow the year again.
    chosenCentury = card.century === currentChapter(cards, store.year)?.century ? null : card.century;
    renderChapters();
  }

  prevButton.addEventListener("click", () => page(-1));
  nextButton.addEventListener("click", () => page(1));

  /** True when the card's records (the century being lived, its events, stats or realms) moved on. */
  const chaptersMoved = (): boolean =>
    store.events.length !== seenEvents ||
    store.stats.length !== seenStats ||
    store.civs.size !== seenCivs ||
    centuryOf(store.year) !== seenCentury;

  function openKeyEvent(event: StoryEvent): void {
    const original = originalOf(event, store);
    if (original) world.showEvent(original);
  }

  // ---- Photo mode and the screensaver ----

  const caption = make("p", { class: "story-caption" });
  const leave = make("button", { type: "button", class: "story-leave" }, "Leave photo mode");
  const bar = make("div", { class: "story-bar", hidden: true }, caption, leave);
  document.body.append(bar);

  let photo = false;
  let saver = false;
  let resumeTo: 0 | 1 | 5 | 25 | null = null;
  let wake: { release(): Promise<void> } | null = null;
  let start: { x: number; y: number } | null = null;
  let helper = 0;

  const setCaption = (): void => {
    caption.textContent = `${info.name}, ${formatYear(store.year)}`;
  };

  function setPhoto(on: boolean, asSaver = false): void {
    if (on === photo && asSaver === saver) return;
    photo = on;
    saver = on && asSaver;
    document.body.classList.toggle("photo", photo);
    document.body.classList.toggle("saver", saver);
    bar.hidden = !photo;
    leave.textContent = saver ? "Leave screensaver" : "Leave photo mode";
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
      option("Title cards", "cards", "A card as each age begins, and one naming the century that has just closed. Slow speeds only for centuries."),
      option("Fly to big moments", "fly", "The camera goes to world firsts and big events by itself. Off until you turn it on. It leaves you alone after you move the map."),
    ),
    group("Look without the clutter", make("div", { class: "story-row" }, photoButton, saverButton), make("p", { class: "caption" }, "Photo mode hides every panel. The screensaver does too, keeps the world running and flies to big moments. Any key or mouse move ends it.")),
    group("Places", make("div", { class: "story-row" }, nameInput, addButton), markList, back, backNote),
    group("Chapters", chapterBox),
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
    // Opening the panel always starts on the chapter the world is living.
    chosenCentury = null;
    renderChapters();
    body.focus();
  }

  renderSeen();

  return {
    frame(changes: Changes | null, view: View): void {
      live = view.live;
      if (!changes) return;
      for (const event of changes.events) chapters.add(event);
      if (open && chaptersMoved()) renderChapters();
      const quiet = world.god.skipping;
      if (store.furthestAge > age) {
        const first = changes.civs.find((civ) => civ.age === store.furthestAge && civ.stage > 0);
        age = store.furthestAge;
        if (settings.cards && !quiet && live) showCard(ageCard(age, first?.name ?? null, store.year), "age");
      }
      const now = centuryOf(store.year);
      if (now !== century) {
        const closed = century;
        century = now;
        if (settings.cards && !quiet && live && world.speed() <= 5 && cardKind !== "age" && chapters.centuries().includes(closed)) {
          showCard(chapterCard(chapters.get(closed, civName)), "chapter");
        }
      }
      if (photo) setCaption();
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
