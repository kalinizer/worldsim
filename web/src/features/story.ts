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
import { addNote, loadNotes, MAX_NOTE_TEXT, MAX_NOTES, removeNote, saveNotes, type NoteDraft, type WatchNote } from "./watch-notes";
import "./story.css";

const ICON = "M3 3.5h4.5A2 2 0 0 1 9 4.3a2 2 0 0 1 1.5-.8H15v10.5h-4.5A2 2 0 0 0 9 14.8a2 2 0 0 0-1.5-.8H3zM9 4.3v10.5";
const CARD_MS = 4500;
const FLIGHT_MS = 900;
/** After the viewer moves the map, flights wait this long. */
const HANDS_OFF_MS = 15_000;
const SAVER_SPEED = 5;
const SLOP = 12;
/** Styles for the notes group inside the story panel, matching its other controls. */
const NOTE_CSS = `
.story-note-target { color: var(--brass); }
.story-note-text { width: 100%; min-height: 44px; padding: 5px 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface-raised); font: 400 13px/18px var(--sans); resize: vertical; }
.story-note-text:focus-visible { outline: 2px solid var(--text-primary); outline-offset: 2px; }
.story-notes { display: grid; gap: 6px; }
.story-note-year { margin-top: 6px; color: var(--brass); font: 500 11px/14px var(--sans); letter-spacing: 0.08em; text-transform: uppercase; }
.story-note { display: grid; grid-template-columns: 1fr auto; gap: 2px 6px; align-items: start; }
.story-note-body { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14px; line-height: 20px; }
.story-note .caption { grid-column: 1; }
.story-note .story-drop { grid-column: 2; grid-row: 1 / span 2; }
`;

/** Title cards, chapter names, a camera that can follow the story, bookmarks, photo mode and a screensaver. */
export function setUp(world: World): Feature {
  const { store, map, info } = world;
  const seed = info.seed;
  const settings = loadStory();
  const chapters = new Chapters();
  const regions = new Map(info.regions.map((region) => [region.id, region]));
  let marks = loadMarks(seed);
  let seen: Seen | null = loadSeen(seed);
  let age = store.furthestAge;
  let open = false;
  let live = true;
  let flightId = 0;
  let lastFlight = -1e9;
  let touched = -1e9;
  let cardTimer = 0;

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

  // ---- Notes ----

  const placeName = (id: number): string => regions.get(id)?.name ?? `Place ${id}`;
  let notes = loadNotes(seed);
  /** A note is pinned to the current year unless the viewer turns the year off. */
  let noteYearOn = true;
  /** A note is pinned to the place nearest the camera middle unless the viewer turns the place off. */
  let notePlaceOn = false;

  /** The place nearest the camera middle, as bookmarks find it. */
  function middlePlace(): number {
    const { x, y } = map.camera.center;
    const wrapped = ((x % info.width) + info.width) % info.width;
    return nearestRegion(info.regions, wrapped, y, info.width)?.id ?? 0;
  }

  const chosenYear = (): number | null => (noteYearOn ? store.year : null);
  const chosenPlace = (): number => (notePlaceOn ? middlePlace() : 0);

  const noteTarget = make("p", { class: "caption story-note-target", "aria-live": "polite" });
  const noteText = make("textarea", {
    class: "story-note-text", rows: "2", maxlength: String(MAX_NOTE_TEXT), "aria-label": "Note text",
    placeholder: "Your own words about this year or place",
  });
  const noteYearButton = make("button", { type: "button", "aria-pressed": "true" }, "This year");
  const notePlaceButton = make("button", { type: "button", "aria-pressed": "false" }, "This place");
  const noteAddButton = make("button", { type: "button" }, "Add note");
  const noteList = make("ul", { class: "story-notes", "aria-label": "Notes" });

  const noteTargetText = (): string => {
    const year = chosenYear();
    const place = chosenPlace();
    if (year !== null && place) return `${formatYear(year)}, ${placeName(place)}`;
    if (year !== null) return `Year: ${formatYear(year)}`;
    return place ? `Place: ${placeName(place)}` : "Pick a year or a place";
  };

  /** What the target line last showed, so a passing frame only redraws it when the year or place changes. */
  let targetKey = "";
  const targetNow = (): string => (notePlaceOn ? `${store.year}:${Math.round(map.camera.center.x)}:${Math.round(map.camera.center.y)}` : `${store.year}`);

  function renderNoteTarget(): void {
    const place = middlePlace();
    targetKey = targetNow();
    noteTarget.textContent = noteTargetText();
    noteYearButton.setAttribute("aria-pressed", String(noteYearOn));
    notePlaceButton.setAttribute("aria-pressed", String(notePlaceOn));
    notePlaceButton.disabled = place === 0;
    notePlaceButton.textContent = place ? placeName(place) : "This place";
    noteAddButton.disabled = notes.length >= MAX_NOTES || (chosenYear() === null && chosenPlace() === 0);
  }

  const keepNotes = (next: WatchNote[]): void => {
    notes = next;
    saveNotes(seed, notes);
    renderNotes();
  };

  const plainNote = (note: WatchNote): string => note.text.replace(/\s+/g, " ").trim();

  function renderNotes(): void {
    renderNoteTarget();
    if (notes.length === 0) {
      noteList.replaceChildren(make("li", { class: "caption" }, "No notes yet. Add one for a year or a place."));
      return;
    }
    const items: HTMLElement[] = [];
    // Newest year first, and place-only notes after the years; notes of one year keep id order.
    const rank = (year: number | null): number => (year === null ? -Infinity : year);
    const years = [...new Set(notes.map((note) => note.year))].sort((a, b) => rank(b) - rank(a));
    for (const year of years) {
      items.push(make("li", { class: "story-note-year" }, year === null ? "Places only" : formatYear(year)));
      for (const note of notes.filter((one) => one.year === year)) {
        const drop = make("button", { type: "button", class: "story-drop", "aria-label": `Remove note ${plainNote(note)}`, "data-key": `note${note.id}` }, "×");
        drop.addEventListener("click", () => keepNotes(removeNote(notes, note.id)));
        // The heading names the year, so a note under it only adds its place.
        const place = note.region ? make("span", { class: "caption" }, placeName(note.region)) : null;
        items.push(make("li", { class: "story-note" }, make("p", { class: "story-note-body" }, note.text), place, drop));
      }
    }
    refill(noteList, ...items);
  }

  function addWatchNote(): void {
    const draft: NoteDraft = { text: noteText.value, year: chosenYear(), region: chosenPlace() };
    const next = addNote(notes, draft);
    // A refused note (empty text, no target or a full shelf) leaves the text in place.
    if (next.length === notes.length) {
      renderNoteTarget();
      return;
    }
    noteText.value = "";
    keepNotes(next);
  }

  noteAddButton.addEventListener("click", addWatchNote);
  noteText.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      addWatchNote();
    }
  });
  noteYearButton.addEventListener("click", () => {
    noteYearOn = !noteYearOn;
    renderNoteTarget();
  });
  notePlaceButton.addEventListener("click", () => {
    notePlaceOn = !notePlaceOn;
    renderNoteTarget();
  });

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
  // The notes styles travel with the panel instead of story.css, so the feature keeps its look in one place.
  panel.append(make("style", {}, NOTE_CSS));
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
    group(
      "Notes",
      make("p", { class: "caption" }, "Keep your own notes on a year or a place. They stay in this browser for this world only."),
      noteTarget,
      make("div", { class: "story-row" }, noteYearButton, notePlaceButton, noteAddButton),
      noteText,
      noteList,
    ),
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
    renderNotes();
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
        if (settings.cards && !quiet && live) showCard(ageCard(age, first?.name ?? null, store.year));
      }
      // Chapter covers come from the core's story layer now (saga.ts).
      if (photo) setCaption();
      // The world's year passes as frames arrive, and the place moves with the camera; redraw the target then.
      if (open && targetNow() !== targetKey) renderNoteTarget();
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
