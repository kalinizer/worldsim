import { Container, Sprite, type Texture } from "pixi.js";
import type { Arc, Chapter, HistoryEvent, Person, StoryNote, Tie } from "../contract";
import type { Feature, View, World } from "../feature";
import { CIV_COLORS, OCEAN_DEEP } from "../map/palette";
import { pixelTexture } from "../map/view";
import { portrait } from "../sprites/face";
import { paintSprite } from "../sprites/paint";
import { make, refill } from "../ui/dom";
import { proverbOf } from "../ui/proverbs";
import { rateText } from "../ui/speed";
import { civColor, eventText, plainText } from "../ui/text";
import { seedsText } from "../seed";
import { formatYear } from "../year";
import { Director, loadDirector, newCentury, saveDirector, TOUR_STOP_MS, tourStops, type DirectorSettings, type Seen } from "./director-logic";
import { ageOf } from "./people-logic";
import {
  coverOf,
  isToastNote,
  addGrave, graveText, loadGraves, loadPins, saveGraves, type Grave,
  MOST_PINS,
  nextToFollow,
  type Offer,
  previously,
  savePins,
  storms,
  tieLine,
  touchesPins,
} from "./saga-logic";
import "./saga.css";

const ICON = "M4 2.5h8.5v13H4a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 4 2.5zM2.5 13.5A1.5 1.5 0 0 1 4 12h8.5M6 6h4M6 8.5h4";
const COVER_MS = 9_000;
const TOAST_MS = 6_000;
const CAPTION_MS = 5_000;
const CUT_GAP_MS = 7_000;
const MOST_TOASTS = 3;
/** The browser tab was hidden at least this long before a "Previously" card is shown. */
const AWAY_MS = 60_000;
const STORM_FRAME_MS = 450;
/** Storm cloud, 8 x 8: stone and dark cloud, a pale bolt in the second frame. */
const STORM_GRIDS = [
  ["..3333..", ".333333.", "33388333", "38888883", ".888888.", "........", "........", "........"],
  ["..3333..", ".333333.", "33388333", "38888883", ".884888.", "...4....", "..4.....", "........"],
] as const;

type Tab = "chapters" | "arcs" | "cast" | "pins" | "narrator" | "watching";

/**
 * The story layer on the page: chapters with covers and a cast, arcs, the people worth following,
 * up to five pins, omens and storm clouds, and a director that slows playback for what matters.
 */
export function setUp(world: World): Feature {
  const { store, map, info } = world;
  const book = store.story;
  const settings: DirectorSettings = loadDirector();
  const director = new Director(settings);
  const pins = loadPins(info.seed);
  let graves = loadGraves(info.seed);
  /** 0882: pins whose realm fell or whose person died move to the graves, with their dates. */
  const bury = (grave: Grave): void => {
    graves = addGrave(graves, grave);
    saveGraves(info.seed, graves);
  };
  const buryFallen = (): void => {
    for (const pin of [...pins.list]) {
      if (pin.kind !== "civ") continue;
      const civ = store.civs.get(pin.id);
      if (!civ || civ.endedYear === null) continue;
      pins.remove("civ", civ.id);
      savePins(info.seed, pins);
      bury({ kind: "civ", id: civ.id, name: civ.name, from: civ.foundedYear, to: civ.endedYear });
      toast(`${civ.name} has fallen. It is remembered under Pins.`, "pinned");
    }
  };
  const regions = new Map(info.regions.map((r) => [r.id, r]));
  let tab: Tab = "chapters";
  let open = false;
  let following = 0;
  let followedTies: Awaited<ReturnType<World["askTies"]>> = null;
  let applied: number | null = null;
  let age = store.furthestAge;
  let seenChapters = book.chapters.length;
  let notesSeen = book.notes.length;
  let lastCut = -1e9;
  let hiddenAt = 0;
  let awayChapter = 0;
  let renderedKey = "";

  const personName = (id: number) => store.persons.get(id)?.name ?? "someone";
  const civName = (id: number) => store.civs.get(id)?.name ?? "an unknown realm";
  const face = (person: Person, size = 36) => {
    const civ = store.civs.get(person.civ);
    return portrait(
      { id: person.id, parent: person.parent, kind: person.kind, age: ageOf(person, store.year), civAge: civ?.age ?? 0, folk: civ?.folk ?? 0, color: CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0] },
      size,
    );
  };
  const link = (label: string, press: () => void, className = "link") => {
    const button = make("button", { type: "button", class: className }, label);
    button.addEventListener("click", press);
    return button;
  };

  // ---- Panel ----

  const { panel, body } = world.panels.make("saga-panel", "The story so far");
  const tool = world.addTool("The story so far", "k", ICON, () => (open ? world.panels.close() : show()));

  function show(next?: Tab): void {
    if (next) tab = next;
    open = true;
    tool.setAttribute("aria-pressed", "true");
    render(true);
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
  }

  function render(force = false): void {
    if (!open) return;
    const key = `${tab}|${book.chapters.length}|${book.arcs.size}|${book.notes.length}|${book.cast.map((c) => c.person).join(",")}|${pins.list.length}|${following}|${followedTies?.person ?? 0}`;
    if (!force && key === renderedKey) return;
    renderedKey = key;
    const tabs = make("div", { class: "chips", role: "tablist" });
    const names: [Tab, string][] = [
      ["chapters", "Chapters"],
      ["arcs", "Stories"],
      ["cast", "Cast"],
      ["pins", `Pins ${pins.list.length}/${MOST_PINS}`],
      ["narrator", "Omens"],
      ["watching", "Watching"],
    ];
    for (const [id, label] of names) {
      const chip = link(label, () => {
        tab = id;
        render(true);
        body.scrollTop = 0;
      }, "chip");
      chip.setAttribute("role", "tab");
      chip.setAttribute("aria-selected", String(tab === id));
      tabs.append(chip);
    }
    const content = make("div", { class: "saga-content" });
    refill(body, make("div", { class: "saga" }, tabs, content));
    if (tab === "chapters") renderChapters(content);
    else if (tab === "arcs") renderArcs(content);
    else if (tab === "cast") renderCast(content);
    else if (tab === "pins") renderPins(content);
    else if (tab === "narrator") renderNotes(content);
    else renderWatching(content);
  }

  function personButton(id: number, extra: string): HTMLElement {
    const person = store.persons.get(id);
    if (!person) return make("span", { class: "caption" }, "Unknown");
    const button = make("button", { type: "button", class: "saga-person", "data-key": `p${id}` });
    button.style.setProperty("--color", civColor(store.civs.get(person.civ)));
    button.append(face(person), make("span", { class: "who" }, make("b", {}, person.name), make("small", {}, extra)));
    if (person.diedYear !== null) button.classList.add("dead");
    button.addEventListener("click", () => follow(id));
    return button;
  }

  function renderChapters(into: HTMLElement): void {
    const items: HTMLElement[] = [];
    if (book.prologue) items.push(make("section", { class: "saga-prologue" }, make("h4", {}, "Prologue"), eventText(book.prologue)));
    const chapters = [...book.chapters].reverse();
    if (chapters.length === 0) items.push(make("p", { class: "caption" }, "The first chapter closes after a hundred years."));
    for (const chapter of chapters) items.push(chapterBlock(chapter));
    into.append(...items);
  }

  function chapterBlock(chapter: Chapter): HTMLElement {
    const cover = coverOf(chapter);
    const lines = make("ul", { class: "saga-summary" }, ...chapter.summary.map((line) => make("li", {}, eventText(line))));
    const cast = make("div", { class: "saga-cast" }, ...chapter.cast.map((entry) => personButton(entry.person, plainRole(entry.role))));
    const picks = chapter.picks.filter((id) => store.persons.get(id)?.diedYear === null);
    const pickRow = picks.length
      ? make("div", { class: "saga-picks" }, make("h4", {}, "Worth following next"), ...picks.map((id) => personButton(id, roleOf(id))))
      : null;
    const biggest = chapter.biggest ? store.event(chapter.biggest) : undefined;
    return make(
      "article",
      { class: "saga-chapter" },
      make("p", { class: "kicker" }, `${cover.kicker} · ${cover.years}`),
      make("h3", {}, eventText(cover.title)),
      make("p", { class: "era" }, eventText(cover.era)),
      epigraph(chapter),
      lines,
      chapter.cast.length ? make("h4", {}, "Cast") : null,
      cast,
      pickRow,
      biggest ? link("Show the biggest moment", () => world.showEvent(biggest)) : null,
    );
  }

  /** 0876: a saying of the people at the heart of the chapter, as its epigraph. */
  function epigraph(chapter: Chapter): HTMLElement | null {
    const civ = chapter.cast.map((entry) => store.civs.get(entry.civ)).find((c) => c?.folk);
    const folk = civ ? store.folks.get(civ.folk) : undefined;
    if (!folk) return null;
    return make("blockquote", { class: "saga-epigraph" }, make("p", {}, proverbOf(folk.culture, folk.id * 31 + chapter.index)), make("cite", {}, `a saying of the ${folk.name}`));
  }

  function arcBlock(arc: Arc): HTMLElement {
    const years = arc.endYear === null ? `${formatYear(arc.startYear)}, still going` : `${formatYear(arc.startYear)} to ${formatYear(arc.endYear)}`;
    const events = arc.events
      .map((id) => store.event(id))
      .filter((e): e is HistoryEvent => e !== undefined)
      .map((e) => make("li", {}, link(formatYear(e.year), () => world.showEvent(e), "year-link"), " ", eventText(e.text)));
    return make(
      "article",
      { class: `saga-arc${arc.endYear === null ? " open" : ""}` },
      make("p", { class: "kicker" }, `${ARC_WORDS[arc.kind] ?? "Story"} · ${years}`),
      make("h3", {}, eventText(arc.title)),
      arc.recap ? make("p", {}, eventText(arc.recap)) : null,
      events.length ? make("ol", { class: "saga-events" }, ...events) : null,
      arc.region ? link("Show on the map", () => world.jumpTo(arc.region)) : null,
    );
  }

  function renderArcs(into: HTMLElement): void {
    const open = book.openArcs();
    const closed = [...book.arcs.values()].filter((a) => a.endYear !== null).sort((a, b) => (b.endYear ?? 0) - (a.endYear ?? 0) || b.id - a.id).slice(0, 30);
    into.append(
      make("h4", {}, `Going on now (${open.length})`),
      ...(open.length ? open.slice(0, 30).map(arcBlock) : [make("p", { class: "caption" }, "No story is unfolding right now.")]),
      make("h4", {}, "Told"),
      ...(closed.length ? closed.map(arcBlock) : [make("p", { class: "caption" }, "No story has ended yet.")]),
    );
  }

  function renderCast(into: HTMLElement): void {
    const last = book.chapters.at(-1);
    into.append(make("p", { class: "caption" }, "The people who matter most right now. Pick one to follow."));
    into.append(...book.cast.map((entry) => personButton(entry.person, plainRole(entry.role))));
    if (book.cast.length === 0) into.append(make("p", { class: "caption" }, "No one stands out yet."));
    if (last?.picks.length) {
      into.append(make("h4", {}, `Picks for chapter ${last.index + 1}`), ...last.picks.map((id) => personButton(id, roleOf(id))));
    }
  }

  function renderPins(into: HTMLElement): void {
    into.append(make("p", { class: "caption" }, `Pin up to ${MOST_PINS} realms or people. Their news pops up, and big events in them slow the clock.`));
    if (following) {
      const person = store.persons.get(following);
      if (person) {
        const strip = make("div", { class: "saga-ties" });
        if (followedTies) {
          const group = (title: string, ties: Tie[]) =>
            ties.length ? make("div", {}, make("h4", {}, title), ...ties.map((t) => make("p", {}, link(tieLine(t, personName), () => follow(t.person))))) : null;
          strip.append(
            ...[group("Family", followedTies.family), group("Allies", followedTies.allies), group("Rivals", followedTies.rivals)].filter((g): g is HTMLDivElement => g !== null),
          );
          if (!strip.childElementCount) strip.append(make("p", { class: "caption" }, "No ties known yet."));
        }
        into.append(
          make("h4", {}, "Following"),
          personButton(person.id, `${roleOf(person.id)}${person.diedYear === null ? `, age ${ageOf(person, store.year)}` : `, died ${formatYear(person.diedYear)}`}`),
          strip,
          link("Stop following", () => {
            pins.remove("person", following);
            following = 0;
            savePins(info.seed, pins);
            render(true);
          }),
        );
      }
    }
    into.append(make("h4", {}, "Pins"));
    if (pins.list.length === 0) into.append(make("p", { class: "caption" }, "Nothing pinned. Use Pin in a realm's row below, or follow a person."));
    for (const pin of pins.list) {
      const label = pin.kind === "civ" ? civName(pin.id) : personName(pin.id);
      into.append(make("p", { class: "saga-pin" }, make("span", {}, label), link("Unpin", () => {
        pins.remove(pin.kind, pin.id);
        if (pin.kind === "person" && pin.id === following) following = 0;
        savePins(info.seed, pins);
        render(true);
      })));
    }
    if (graves.length > 0) {
      into.append(make("h4", {}, "Remembered"));
      for (const grave of graves) {
        const open = link(graveText(grave), () => (grave.kind === "civ" ? world.openCiv(grave.id) : world.openPerson(grave.id)));
        into.append(make("p", { class: "saga-pin saga-grave" }, open));
      }
    }
    into.append(make("h4", {}, "Pin a realm"));
    for (const civ of store.realms().slice(0, 12)) {
      const pinned = pins.has("civ", civ.id);
      const row = make("p", { class: "saga-pin" }, make("span", {}, civ.name), link(pinned ? "Pinned" : "Pin", () => {
        if (pinned) pins.remove("civ", civ.id);
        else if (pins.add({ kind: "civ", id: civ.id }) === "full") toast(`Only ${MOST_PINS} pins. Unpin one first.`);
        savePins(info.seed, pins);
        render(true);
      }));
      into.append(row);
    }
  }

  function renderNotes(into: HTMLElement): void {
    const notes = book.notes.slice(-80).reverse();
    into.append(make("p", { class: "caption" }, "Omens, obituaries, prophecies and legends, newest first."));
    if (notes.length === 0) into.append(make("p", { class: "caption" }, "The narrator has nothing to say yet."));
    for (const note of notes) {
      const row = make("p", { class: `saga-note kind-${note.kind}` }, make("small", {}, `${formatYear(note.year)} · ${NOTE_WORDS[note.kind] ?? "Note"}`), eventText(note.text));
      if (note.region) row.append(" ", link("Show", () => world.jumpTo(note.region)));
      into.append(row);
    }
  }

  function renderWatching(into: HTMLElement): void {
    const toggle = (key: keyof DirectorSettings, label: string, hint: string) => {
      const box = make("input", { type: "checkbox" }) as HTMLInputElement;
      box.checked = settings[key] as boolean;
      box.addEventListener("change", () => {
        (settings[key] as boolean) = box.checked;
        saveDirector(settings);
      });
      return make("label", { class: "saga-setting" }, box, make("span", {}, make("b", {}, label), make("small", {}, hint)));
    };
    const slider = make("input", { type: "range", min: "50", max: "95", step: "5", value: String(settings.threshold), "aria-label": "How big an event must be to slow the clock" }) as HTMLInputElement;
    const sliderValue = make("span", { class: "caption" }, String(settings.threshold));
    slider.addEventListener("input", () => {
      settings.threshold = Number(slider.value);
      sliderValue.textContent = slider.value;
      saveDirector(settings);
    });
    into.append(
      make("p", { class: "caption" }, "These change only how fast the years play. A year is always a year."),
      toggle("autoSlow", "Slow down for big events", "Near the camera, in a pin, or at the climax of a story."),
      toggle("moments", "Slow down for every watch moment", "Coronations, new realms and declarations of war."),
      toggle("ages", "Slow down when an age begins", "The first year of a new age runs at watch speed."),
      toggle("calm", "Hurry through quiet years", "After fifty years with nothing big, one step faster."),
      toggle("cuts", "Let the camera cut to events", "At slow speeds, with a caption."),
      toggle("tour", "Tour the great realms each century", "At slow speeds the camera visits the three biggest capitals."),
      make("label", { class: "saga-setting" }, make("span", {}, make("b", {}, "How big is big"), make("small", {}, "Importance an event needs, from 50 to 95.")), slider, sliderValue),
      make("p", { class: "caption" }, "Keys: J skips to the next big event, comma and period step the speed."),
    );
  }

  function roleOf(id: number): string {
    const entry = book.cast.find((c) => c.person === id);
    if (entry) return plainRole(entry.role);
    const person = store.persons.get(id);
    return person ? civName(person.civ) : "";
  }

  // ---- Following one person (1301) and pins (0881) ----

  function follow(id: number): void {
    const person = store.persons.get(id);
    if (!person) return;
    if (following && following !== id) pins.replace({ kind: "person", id: following }, { kind: "person", id });
    else if (pins.add({ kind: "person", id }) === "full") {
      toast(`Only ${MOST_PINS} pins. Unpin one to follow ${person.name}.`);
      return;
    }
    following = id;
    savePins(info.seed, pins);
    followedTies = null;
    void world.askTies(id).then((ties) => {
      if (following === id) {
        followedTies = ties;
        render(true);
      }
    });
    if (person.region) world.jumpTo(person.region);
    show("pins");
  }

  function checkFollowed(): void {
    if (!following) return;
    const person = store.persons.get(following);
    if (!person || person.diedYear === null) return;
    const ofYear = store.events.filter((e) => e.year === person.diedYear);
    const offers = nextToFollow(person, store.persons, (civ) => store.civs.get(civ)?.ruler ?? 0, ofYear);
    const dead = following;
    following = 0;
    pins.remove("person", dead);
    savePins(info.seed, pins);
    bury({ kind: "person", id: person.id, name: person.house ? `${person.name} ${person.house}` : person.name, from: person.bornYear, to: person.diedYear });
    offerNext(person, offers);
  }

  // ---- Cards: covers, previously, offers ----

  const cardKicker = make("p", { class: "kicker" });
  const cardTitle = make("h2", {});
  const cardEra = make("p", { class: "era" });
  const cardBody = make("div", { class: "saga-card-body" });
  const cardMap = make("canvas", { class: "saga-map", width: "240", height: "135", "aria-hidden": "true" }) as HTMLCanvasElement;
  const cardClose = make("button", { type: "button", class: "close", "aria-label": "Close" }, "×");
  const card = make("section", { class: "panel saga-card", role: "status", "aria-live": "polite", hidden: true }, cardClose, cardKicker, cardTitle, cardEra, cardMap, cardBody);
  document.body.append(card);
  let cardTimer = 0;
  cardClose.addEventListener("click", () => {
    card.hidden = true;
  });

  function showCard(kicker: string, title: string, era: string, content: HTMLElement[], snapshot: View | null, stay = false): void {
    cardKicker.textContent = kicker;
    cardTitle.replaceChildren(eventText(title));
    cardEra.replaceChildren(eventText(era));
    cardBody.replaceChildren(...content);
    cardMap.hidden = snapshot === null;
    if (snapshot) paintSnapshot(snapshot);
    card.hidden = false;
    clearTimeout(cardTimer);
    if (!stay) cardTimer = window.setTimeout(() => (card.hidden = true), COVER_MS);
  }

  /** A small picture of who holds the land, for the chapter cover. */
  function paintSnapshot(view: View): void {
    const context = cardMap.getContext("2d");
    if (!context) return;
    const w = cardMap.width;
    const h = cardMap.height;
    const image = context.createImageData(w, h);
    const sx = info.width / w;
    const sy = info.height / h;
    const parse = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    const sea = parse(OCEAN_DEEP);
    const wild = parse(CIV_COLORS[0][1]);
    const colors = new Map<number, number[]>();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cell = Math.floor(y * sy) * info.width + Math.floor(x * sx);
        const region = world.cells.cellRegion[cell] ?? 0;
        let rgb = sea;
        if (region !== 0) {
          const owner = view.lands.owner[region] ?? 0;
          if (owner === 0) rgb = wild;
          else {
            let c = colors.get(owner);
            if (!c) {
              c = parse((CIV_COLORS[view.moment.civs.get(owner)?.color ?? 0] ?? CIV_COLORS[0])[0]);
              colors.set(owner, c);
            }
            rgb = c;
          }
        }
        image.data.set([rgb[0]!, rgb[1]!, rgb[2]!, 255], (y * w + x) * 4);
      }
    }
    context.putImageData(image, 0, 0);
  }

  function coverCard(chapter: Chapter, view: View): void {
    const cover = coverOf(chapter);
    const before = book.chapters.find((c) => c.index === chapter.index - 1);
    const content: HTMLElement[] = [];
    if (before) content.push(make("p", { class: "previously" }, make("b", {}, "Previously: "), eventText(before.title), ". "));
    content.push(make("ul", { class: "saga-summary" }, ...chapter.summary.slice(0, 3).map((line) => make("li", {}, eventText(line)))));
    if (chapter.cast.length) {
      content.push(make("h4", {}, "Cast"), make("div", { class: "saga-cast row" }, ...chapter.cast.slice(0, 5).map((e) => personButton(e.person, plainRole(e.role)))));
    }
    const kicker = `${cover.kicker} closes · ${cover.years}`;
    const save = link("Save as image", () => saveCover(kicker, cover.title, cover.era, chapter.summary.slice(0, 3)), "chip");
    content.push(make("div", { class: "row" }, save));
    showCard(kicker, cover.title, cover.era, content, view);
  }

  /** 1175: the chapter cover as one picture to keep or share: the map, the title and three events. */
  function saveCover(kicker: string, title: string, era: string, lines: readonly string[]): void {
    const [W, H] = [1200, 630];
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext("2d");
    if (!g) return;
    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim() || "#000";
    const font = (name: string) => css.getPropertyValue(name).trim() || "serif";
    g.fillStyle = color("--canvas");
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = false;
    g.drawImage(cardMap, 0, 0, W, (W * cardMap.height) / cardMap.width);
    g.globalAlpha = 0.85;
    g.fillStyle = color("--surface");
    g.fillRect(0, 300, W, H - 300);
    g.globalAlpha = 1;
    const write = (text: string, x: number, y: number, size: number, family: string, fill: string, most = W - 2 * x) => {
      g.font = `${size}px ${family}`;
      g.fillStyle = fill;
      let shown = text;
      while (shown.length > 1 && g.measureText(shown).width > most) shown = `${shown.slice(0, -2)}…`;
      g.fillText(shown, x, y);
    };
    const [sans, serif] = [font("--sans"), font("--serif")];
    write(plainText(kicker), 48, 352, 22, sans, color("--brass"));
    write(plainText(title), 48, 412, 52, serif, color("--text-primary"));
    write(plainText(era), 48, 452, 24, serif, color("--text-secondary"));
    lines.forEach((line, i) => write(`· ${plainText(line)}`, 48, 500 + i * 32, 21, sans, color("--text-primary")));
    write(`${info.name} · ${seedsText(info.seed, info.settings?.history)}`, 48, H - 20, 16, sans, color("--text-muted"));
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = make("a", { href: url, download: `${info.name} - ${plainText(title)}.png` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
    }, "image/png");
  }

  function offerNext(dead: Person, offers: Offer[]): void {
    const buttons = offers.map((offer) => {
      const button = link(`Follow ${personName(offer.person)}, ${offer.label}`, () => {
        card.hidden = true;
        follow(offer.person);
      }, "chip");
      return button;
    });
    showCard(
      `${formatYear(dead.diedYear ?? store.year)}`,
      `${dead.name} has died`,
      offers.length ? "Who do you follow now?" : "No one close is left to follow.",
      [make("div", { class: "saga-offers" }, ...buttons)],
      null,
      true,
    );
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      hiddenAt = performance.now();
      awayChapter = book.chapters.at(-1)?.index ?? 0;
    } else if (hiddenAt && performance.now() - hiddenAt >= AWAY_MS) {
      const recap = previously(book.chapters, awayChapter);
      if (recap) showCard("While you were away", recap.title, "", [make("ul", { class: "saga-summary" }, ...recap.lines.map((l) => make("li", {}, eventText(l))))], null);
    }
  });

  // ---- Toasts and captions ----

  const toasts = make("ol", { class: "saga-toasts", "aria-live": "polite" });
  const caption = make("p", { class: "saga-caption", hidden: true });
  document.body.append(toasts, caption);
  let captionTimer = 0;

  function toast(text: string, kind = ""): void {
    const item = make("li", { class: `panel saga-toast ${kind}` }, eventText(text));
    toasts.append(item);
    while (toasts.childElementCount > MOST_TOASTS) toasts.firstElementChild?.remove();
    window.setTimeout(() => item.remove(), TOAST_MS);
  }

  function cutTo(event: HistoryEvent): void {
    const now = performance.now();
    if (now - lastCut < CUT_GAP_MS) return;
    lastCut = now;
    world.showEvent(event);
    caption.replaceChildren(make("small", {}, formatYear(event.year)), " ", eventText(event.text));
    caption.hidden = false;
    clearTimeout(captionTimer);
    captionTimer = window.setTimeout(() => (caption.hidden = true), CAPTION_MS);
  }

  let touring = 0;
  function tour(): void {
    const stops = tourStops(store.realms(), (id) => store.settlements.get(id)?.region);
    if (stops.length === 0) return;
    const run = ++touring;
    lastCut = performance.now() + stops.length * TOUR_STOP_MS;
    stops.forEach((region, n) => {
      window.setTimeout(() => {
        if (run !== touring) return;
        world.jumpTo(region);
        const civ = store.realms()[n];
        caption.replaceChildren(make("small", {}, `${formatYear(store.year)}, a new century`), " ", civ ? `${civ.name}, the ${["greatest", "second", "third"][n]} realm` : "");
        caption.hidden = false;
        clearTimeout(captionTimer);
        captionTimer = window.setTimeout(() => (caption.hidden = true), TOUR_STOP_MS);
      }, n * TOUR_STOP_MS);
    });
  }

  // ---- The director's controls on the speed bar ----

  const skipButton = make("button", { type: "button", class: "saga-skip", title: "Skip to the next big event (J)", "aria-label": "Skip to the next big event" });
  const skipIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  skipIcon.setAttribute("viewBox", "0 0 16 16");
  skipIcon.setAttribute("aria-hidden", "true");
  const skipPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  skipPath.setAttribute("d", "M2 3l6 5-6 5zM8 3l6 5-6 5zM14 3h1.5v10H14z");
  skipIcon.append(skipPath);
  skipButton.append(skipIcon);
  const reason = make("span", { class: "caption saga-reason" });
  const speedPanel = document.querySelector<HTMLElement>(".speed");
  speedPanel?.insertBefore(skipButton, speedPanel.querySelector(".rate"));
  speedPanel?.querySelector(".rate")?.append(reason);
  skipButton.addEventListener("click", () => startSkip());

  function startSkip(): void {
    if (world.speed() === 0) director.choose(1, store.year);
    director.skip();
    applied = 100;
    world.setSpeed(100);
    reason.textContent = "Skipping to the next big event";
  }

  // ---- Storm clouds (1307) ----

  const stormLayer = new Container();
  map.layer("air").addChild(stormLayer);
  const stormTextures: Texture[] = STORM_GRIDS.map((grid) => pixelTexture(paintSprite(grid, CIV_COLORS[0][0], CIV_COLORS[0][1]), 8, 8));
  let stormSprites: Sprite[] = [];
  let stormKey = "";
  let animating = false;

  function drawStorms(view: View): void {
    const list = view.live ? storms(book.tensions) : [];
    const key = list.map((s) => s.region).join(",");
    if (key === stormKey) return;
    stormKey = key;
    for (const sprite of stormSprites) sprite.destroy();
    stormSprites = [];
    for (const storm of list.slice(0, 24)) {
      const region = regions.get(storm.region);
      if (!region) continue;
      const sprite = new Sprite(stormTextures[0]!);
      sprite.anchor.set(0.5, 1);
      sprite.position.set(region.x, region.y - 6);
      sprite.alpha = 0.55 + 0.45 * Math.min(1, (storm.level - 0.6) / 0.4);
      stormLayer.addChild(sprite);
      stormSprites.push(sprite);
    }
    if (stormSprites.length && !animating && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animating = true;
      map.animate((now) => {
        if (stormSprites.length === 0) {
          animating = false;
          return false;
        }
        const step = Math.floor(now / STORM_FRAME_MS);
        stormSprites.forEach((sprite, i) => {
          sprite.texture = stormTextures[(step + i * 3) % 7 === 0 ? 1 : 0]!;
        });
        return true;
      });
    }
  }

  // ---- Each frame ----

  function nearCamera(region: number): boolean {
    if (map.onGlobe) return false;
    const at = regions.get(region);
    if (!at) return false;
    const a = map.toMap({ x: 0, y: 0 });
    const b = map.toMap({ x: window.innerWidth * map.scale, y: window.innerHeight * map.scale });
    return at.x >= Math.min(a.x, b.x) && at.x <= Math.max(a.x, b.x) && at.y >= Math.min(a.y, b.y) && at.y <= Math.max(a.y, b.y);
  }

  return {
    frame(changes, view) {
      if (changes === null) {
        applied = world.speed();
        director.choose(world.speed(), store.year);
        seenChapters = book.chapters.length;
        notesSeen = book.notes.length;
        return;
      }
      const current = world.speed();
      if (current !== applied) {
        director.choose(current, store.year);
        applied = current;
        reason.textContent = "";
      }
      const openArcEvents = new Set(book.openArcs().flatMap((arc) => arc.events));
      const seen: Seen[] = changes.events.map((event) => ({
        id: event.id,
        importance: event.importance,
        moment: book.moments.has(event.id),
        pinned: touchesPins(event, pins, store.persons),
        near: nearCamera(event.region),
        climax: openArcEvents.has(event.id),
      }));
      for (const id of changes.story.moments) book.moments.delete(id);
      const ageBegan = store.furthestAge > age;
      age = store.furthestAge;
      if (current !== 0 || director.skipping) {
        const decision = director.year(store.year, seen, ageBegan);
        if (decision.speed !== current) {
          applied = decision.speed;
          world.setSpeed(decision.speed);
        }
        reason.textContent = decision.reason ? `${decision.reason} (${rateText(decision.speed)})` : "";
        const target = decision.cutTo ? store.event(decision.cutTo) : undefined;
        if (target && view.live) cutTo(target);
        // 0924: a short tour of the greatest capitals as a century turns.
        if (settings.tour && view.live && Math.abs(current) <= 1 && newCentury(store.year - 1, store.year)) tour();
      }

      // Pins and the narrator's lines.
      const pinned = changes.events.filter((e) => e.importance >= 40 && touchesPins(e, pins, store.persons));
      for (const event of pinned.slice(-2)) toast(event.text, "pinned");
      const notes: StoryNote[] = book.notes.slice(notesSeen);
      notesSeen = book.notes.length;
      if (view.live && current !== 0 && current <= 25) {
        for (const note of notes.filter(isToastNote).slice(-2)) toast(note.text, `note kind-${note.kind}`);
      }
      checkFollowed();
      buryFallen();
      // Chapter covers (1312) and the cast at the start of each chapter (1302).
      if (book.chapters.length > seenChapters) {
        const chapter = book.chapters.at(-1)!;
        seenChapters = book.chapters.length;
        if (view.live && current !== 0 && current <= 25) coverCard(chapter, view);
      }
      render();
    },
    draw(view) {
      drawStorms(view);
    },
    key(key) {
      if (key === "k") {
        if (open) world.panels.close();
        else show();
        return true;
      }
      if (key === "j") {
        startSkip();
        return true;
      }
      return false;
    },
  };
}

const ARC_WORDS = ["War", "Rise", "Fall", "Rebellion to empire", "Feud", "Reign", "Last stand"];
const NOTE_WORDS = ["Omen", "Obituary", "Prophecy", "Prophecy fulfilled", "Legend", "Feud", "Turning point", "Story"];

/** A cast role without the asterisks around names. */
function plainRole(role: string): string {
  return role.replaceAll("*", "");
}
