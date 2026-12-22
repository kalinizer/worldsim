import { Container, Sprite, Texture } from "pixi.js";
import { addPage, albumHtml, type AlbumPage } from "./album-logic";
import { RELATIONS, civColor } from "../ui/text";
import { currentTies, ringPlaces, TIE_REALMS } from "./ties-graph-logic";
import { bugReport } from "../ui/bug-report";
import { autoSpeedStep, suggestedSpeed } from "../ui/auto-speed";
import { firstWriting, loadYearZero, saveYearZero } from "../ui/year-zero";
import { genealogyText, houseText, housesOf } from "./genealogy";
import type { Feature, World } from "../feature";
import { getRequested } from "../settings";
import { make, refill } from "../ui/dom";
import { formatYear, setYearZero } from "../year";
import {
  type AccessibilitySettings,
  cssVariables,
  blurSpeed,
  loadAccessibilitySettings,
  MOTION_LABEL,
  MOTION_SETTINGS,
  PANEL_OPACITIES,
  PANEL_OPACITY_LABEL,
  rootAttributes,
  saveAccessibilitySettings,
  TEXT_SIZE_LABEL,
  TEXT_SIZES,
} from "./accessibility-settings";
import { chronicleFileName, chronicleHtml, chronicleMarkdown } from "./chronicle-markdown";
import { compareByIds, suggestPair } from "./compare-civs";
import { eventHeatmaps, HEAT_KINDS, HEAT_TITLE, type HeatKind } from "./event-heatmaps";
import { buildLanguageTree, languageFamilies, lifeSpan } from "./language-tree";
import { seedShareLink } from "./seed-share";
import { civsCsv, statsCsv } from "./stats-csv";
import { addNote, loadNotes, PLAYTEST_TEMPLATE, removeNote, saveNotes } from "./watch-notes";
import "./workshop.css";

const ICON = "M3 14.5l5.5-5.5M10 3.5a3 3 0 0 0 3.8 3.8L15 8.5l-2 2-1.2-1.2A3 3 0 0 0 8 13.1M4 4l3 3";
type Section = "share" | "compare" | "cities" | "heat" | "languages" | "ties" | "notes" | "settings";

/**
 * Tools that already had their logic and tests but no place on the page: sharing a world (0968, 1156),
 * the book and table exports (0841, 0918), comparing two realms (0890, 0966), war and plague heatmaps
 * (0899, 0900), language families (0419, 0464), the watcher's own notes (0912, 1249) and the
 * accessibility settings (0933, 0943, 1256, 1257, 1265).
 */
export function setUp(world: World): Feature {
  const { store, info, map } = world;
  let open = false;
  let section: Section = "share";
  let notes = loadNotes(info.seed);
  let access: AccessibilitySettings = loadAccessibilitySettings();
  let heat: HeatKind | null = null;
  let compare: [number, number] | null = null;
  const regionName = (id: number) => info.regions[id - 1]?.name ?? "the sea";

  applyAccess(access);
  let albumOn = false;
  let albumYear = Number.NaN;
  let album: AlbumPage[] = [];
  // 1261: stop the clock while the window is in the background, if asked to.
  let held: number | null = null;
  const focusChanged = (focused: boolean) => {
    const next = blurSpeed(access, focused, world.speed(), held);
    held = next.held;
    if (next.speed !== null) world.setSpeed(next.speed as Parameters<typeof world.setSpeed>[0]);
  };
  // 0009: auto speed, until the watcher picks a speed of their own.
  let autoLast: number | null = null;
  // 0010: count years from the world's first written records, once some realm keeps them.
  let countFromWriting = loadYearZero(safeStorage());
  let writingYear: number | null = null;
  const applyYearZero = () => setYearZero(countFromWriting ? writingYear : null);
  window.addEventListener("blur", () => focusChanged(false));
  window.addEventListener("focus", () => focusChanged(true));

  const { panel, body } = world.panels.make("workshop-panel", "Workshop");
  const tool = world.addTool("Workshop", "x", ICON, () => (open ? world.panels.close() : show()));

  function show(): void {
    open = true;
    tool.setAttribute("aria-pressed", "true");
    render();
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
  }

  const button = (label: string, press: () => void, className = "chip") => {
    const made = make("button", { type: "button", class: className }, label);
    made.addEventListener("click", press);
    return made;
  };

  function download(name: string, text: string, type: string): void {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = make("a", { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  function render(): void {
    if (!open) return;
    const names: [Section, string][] = [
      ["share", "Share and export"],
      ["compare", "Compare"],
      ["cities", "Biggest cities"],
      ["heat", "Heatmaps"],
      ["languages", "Languages"],
      ["ties", "Ties"],
      ["notes", "My notes"],
      ["settings", "Reading"],
    ];
    const tabs = make("div", { class: "chips", role: "tablist" }, ...names.map(([id, label]) => {
      const chip = button(label, () => {
        section = id;
        render();
      });
      chip.setAttribute("role", "tab");
      chip.setAttribute("aria-selected", String(section === id));
      return chip;
    }));
    const content = make("div", { class: "workshop-content" });
    refill(body, make("div", { class: "workshop" }, tabs, content));
    if (section === "share") renderShare(content);
    else if (section === "compare") renderCompare(content);
    else if (section === "cities") renderCities(content);
    else if (section === "heat") renderHeat(content);
    else if (section === "languages") renderLanguages(content);
    else if (section === "ties") renderTies(content);
    else if (section === "notes") renderNotes(content);
    else renderSettings(content);
  }

  /** 0695: the biggest realms on a ring, with a line for each tie between them now. */
  function renderTies(into: HTMLElement): void {
    const realms = store.realms().slice(0, TIE_REALMS);
    if (realms.length < 2) {
      into.append(make("p", { class: "caption" }, "Ties show once two realms have risen."));
      return;
    }
    const ties = currentTies(store.events, realms.map((r) => r.id), store.year);
    const size = 360;
    const places = ringPlaces(realms.length, size / 2, size / 2, size / 2 - 56);
    const at = new Map(realms.map((r, i) => [r.id, places[i]!]));
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    svg.setAttribute("class", "ties-graph");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Ties between the ${realms.length} biggest realms now`);
    for (const tie of ties) {
      const [p, q] = [at.get(tie.a)!, at.get(tie.b)!];
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", p.x.toFixed(1));
      line.setAttribute("y1", p.y.toFixed(1));
      line.setAttribute("x2", q.x.toFixed(1));
      line.setAttribute("y2", q.y.toFixed(1));
      line.setAttribute("class", `tie status-${tie.status}`);
      svg.append(line);
    }
    realms.forEach((realm, i) => {
      const p = places[i]!;
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", p.x.toFixed(1));
      dot.setAttribute("cy", p.y.toFixed(1));
      dot.setAttribute("r", "6");
      dot.setAttribute("fill", civColor(realm));
      const label = document.createElementNS(NS, "text");
      label.setAttribute("x", p.x.toFixed(1));
      label.setAttribute("y", (p.y + (p.y < size / 2 ? -12 : 20)).toFixed(1));
      label.setAttribute("text-anchor", "middle");
      label.setAttribute("class", "tie-name");
      label.textContent = realm.name;
      svg.append(dot, label);
    });
    const key = make("p", { class: "caption ties-key" }, ...[1, 2, 3, 4].map((status) => make("span", { class: `tie-key status-${status}` }, RELATIONS[status] ?? "")));
    into.append(svg, key, make("p", { class: "caption" }, ties.length ? "Read from the wars, peaces, alliances and pacts in the history." : "None of the biggest realms are allied, trading or at war with each other now."));
  }

  function renderShare(into: HTMLElement): void {
    const link = seedShareLink(info.seed, getRequested(), `${location.origin}${location.pathname}`) ?? "";
    const field = make("input", { type: "text", readonly: true, value: link, "aria-label": "Link to this world" }) as HTMLInputElement;
    const copied = make("span", { class: "caption" });
    into.append(
      make("p", { class: "caption" }, "Anyone who opens this link gets the same world and the same history."),
      field,
      button("Copy link", () => {
        field.select();
        void navigator.clipboard?.writeText(link).then(() => (copied.textContent = "Copied."), () => (copied.textContent = "Select the link and copy it."));
      }),
      copied,
      make("h4", {}, "Export"),
      make("div", { class: "row" },
        button("Chronicle as Markdown", () => download(chronicleFileName({ info }, "md"), chronicleMarkdown({ info, store }), "text/markdown")),
        button("Chronicle as a web page", () => download(chronicleFileName({ info }, "html"), chronicleHtml({ info, store }), "text/html")),
        button("Statistics as CSV", () => download(`${info.name}-statistics.csv`, statsCsv(store.stats), "text/csv")),
        button("Realms as CSV", () => download(`${info.name}-realms.csv`, civsCsv(store.civs), "text/csv")),
        button("Royal houses as text", () => download(`${info.name}-houses.txt`, genealogyText(store.persons.values()), "text/plain")),
      ),
      // 1158: a picture of the map at each turn of a century, saved together as one page.
      make("h4", {}, "Century album"),
      make("p", { class: "caption" }, album.length ? `${album.length} ${album.length === 1 ? "picture" : "pictures"} so far.` : "Turn it on and the map is pictured as each century begins, as you see it then."),
      make(
        "div",
        { class: "row" },
        button(albumOn ? "Stop the album" : "Start the album", () => {
          albumOn = !albumOn;
          render();
        }),
        ...(album.length ? [button("Save the album", () => download(`${info.name}-album.html`, albumHtml(`${info.name}, century by century`, album), "text/html"))] : []),
      ),
    );
    const houses = housesOf(store.persons.values());
    if (houses.length > 0) {
      const pick = make("select", { "aria-label": "Royal house" }, ...houses.map((house) => make("option", { value: house }, house))) as HTMLSelectElement;
      into.append(
        make("div", { class: "row" }, pick, button("This house as text", () => download(`${info.name}-house-${pick.value}.txt`, houseText(store.persons.values(), pick.value), "text/plain"))),
      );
    }
  }

  function renderCompare(into: HTMLElement): void {
    const realms = store.realms();
    if (realms.length < 2) {
      into.append(make("p", { class: "caption" }, "Two realms are needed to compare."));
      return;
    }
    compare ??= suggestPair(store);
    const [a, b] = compare ?? [realms[0]!.id, realms[1]!.id];
    const picker = (value: number, set: (id: number) => void) => {
      const select = make("select", { "aria-label": "Realm" }) as HTMLSelectElement;
      for (const civ of realms) select.append(make("option", { value: String(civ.id), selected: civ.id === value }, civ.name));
      select.addEventListener("change", () => {
        set(Number(select.value));
        render();
      });
      return select;
    };
    into.append(make("div", { class: "row" }, picker(a, (id) => (compare = [id, b])), make("span", {}, "and"), picker(b, (id) => (compare = [a, id]))));
    const result = compareByIds(store, a, b);
    if (!result) return;
    into.append(make("p", {}, result.summary));
    const table = make("table", { class: "compare" }, make("tr", {}, make("th", {}, ""), make("th", {}, result.a.name), make("th", {}, result.b.name)));
    for (const row of result.rows) {
      table.append(make("tr", {}, make("th", {}, row.label), make("td", { class: row.winner === "a" ? "ahead" : "" }, row.a), make("td", { class: row.winner === "b" ? "ahead" : "" }, row.b)));
    }
    into.append(table);
  }

  /** 0234: the ten biggest cities now. */
  function renderCities(into: HTMLElement): void {
    const cities = [...store.standing.values()].sort((a, b) => b.population - a.population || a.id - b.id).slice(0, 10);
    if (cities.length === 0) into.append(make("p", { class: "caption" }, "No towns yet."));
    const list = make("ol", { class: "family" });
    for (const city of cities) {
      const realm = store.civs.get(city.civ)?.name ?? "no realm";
      list.append(make("li", {}, button(city.name, () => world.openCity(city.id), "link"), make("span", { class: "caption" }, ` ${realm}, about ${city.population.toLocaleString("en-US")} people`)));
    }
    into.append(list);
  }

  function renderHeat(into: HTMLElement): void {
    const maps = eventHeatmaps(store.events, info.regions);
    into.append(
      make("p", { class: "caption" }, "Where wars and plagues struck most, over the whole run so far."),
      make("div", { class: "row" }, ...HEAT_KINDS.map((kind) => button(heat === kind ? `Hide ${HEAT_TITLE[kind]}` : `Show ${HEAT_TITLE[kind]} on the map`, () => {
        heat = heat === kind ? null : kind;
        drawHeat();
        render();
      }))),
    );
    for (const kind of HEAT_KINDS) {
      const map = maps[kind];
      into.append(make("h4", {}, `${HEAT_TITLE[kind]}${map.firstYear !== null ? `, ${formatYear(map.firstYear)} to ${formatYear(map.lastYear ?? map.firstYear)}` : ""}`));
      if (map.spots.length === 0) into.append(make("p", { class: "caption" }, "None yet."));
      for (const spot of map.spots.slice(0, 8)) {
        into.append(make("p", { class: "spot" }, button(spot.name, () => world.jumpTo(spot.region), "link"), make("span", { class: "caption" }, ` ${spot.value} · ${Math.round(spot.share * 100)}%`)));
      }
    }
  }

  // The heatmap on the map: one square per hot region, darker for hotter.
  const heatLayer = new Container();
  map.layer("air").addChild(heatLayer);
  function drawHeat(): void {
    heatLayer.removeChildren().forEach((child) => child.destroy());
    if (!heat) return;
    const spots = eventHeatmaps(store.events, info.regions)[heat].spots;
    for (const spot of spots.slice(0, 120)) {
      const square = new Sprite(Texture.WHITE);
      square.tint = heat === "wars" ? 0xd2573f : 0x7a2c3c;
      square.alpha = 0.15 + 0.13 * spot.level;
      square.width = square.height = 10 + spot.level * 2;
      square.anchor.set(0.5);
      square.position.set(spot.x, spot.y);
      heatLayer.addChild(square);
    }
  }

  function renderLanguages(into: HTMLElement): void {
    const tree = buildLanguageTree(store.folks);
    const families = languageFamilies(tree, store.year);
    into.append(make("p", { class: "caption" }, `Peoples grouped by the language they came from. Indented names split off from the one above. The bars show when each lived, from ${formatYear(info.startYear)} to now.`));
    if (families.length === 0) into.append(make("p", { class: "caption" }, "No peoples yet."));
    for (const family of families.slice(0, 20)) {
      const list = make("ul", { class: "family" });
      const walk = (id: number, depth: number) => {
        const node = tree.nodes.get(id);
        if (!node || depth > 8) return;
        const gone = node.endedYear !== null && node.endedYear <= store.year;
        // 0464: a bar under each name shows when that people lived, on the world's own time line.
        const span = lifeSpan(node.foundedYear, node.endedYear, info.startYear, store.year);
        const bar = make("span", { class: "life-bar", title: `${formatYear(node.foundedYear)} to ${gone ? formatYear(node.endedYear!) : "now"}` });
        bar.style.setProperty("--left", `${span.left.toFixed(1)}%`);
        bar.style.setProperty("--width", `${span.width.toFixed(1)}%`);
        const item = make("li", {}, `${node.language} (${node.name})`, gone ? make("span", { class: "caption" }, " gone") : "", bar);
        item.style.marginLeft = `${depth * 12}px`;
        list.append(item);
        for (const child of node.children) walk(child, depth + 1);
      };
      walk(family.root, 0);
      into.append(make("h4", {}, `${family.language} family: ${family.living} of ${family.languages} still spoken`), list);
    }
  }

  function renderNotes(into: HTMLElement): void {
    // The region panel adds notes too, so read them again.
    notes = loadNotes(info.seed);
    const text = make("textarea", { rows: "3", maxlength: "500", "aria-label": "Your note", placeholder: "What you noticed this year" }) as HTMLTextAreaElement;
    // 1249: a template for a playtest session.
    const template = button("Playtest template", () => {
      text.rows = 9;
      text.value = PLAYTEST_TEMPLATE;
      text.focus();
    }, "link");
    const add = button("Add a note for this year", () => {
      if (!text.value.trim()) return;
      notes = addNote(notes, { text: text.value, year: store.year });
      saveNotes(info.seed, notes);
      render();
    });
    into.append(make("p", { class: "caption" }, "Your own notes while watching, kept with this world on this computer. Notes on a place are added from its land panel."), text, add, template);
    for (const note of [...notes].reverse()) {
      const where = [note.year !== null ? formatYear(note.year) : "", note.region ? regionName(note.region) : ""].filter(Boolean).join(", ");
      into.append(make("p", { class: "note" }, make("small", {}, where), ` ${note.text} `, button("Delete", () => {
        notes = removeNote(notes, note.id);
        saveNotes(info.seed, notes);
        render();
      }, "link")));
    }
  }

  function renderSettings(into: HTMLElement): void {
    const choice = <T extends string>(label: string, options: readonly T[], names: Readonly<Record<T, string>>, value: T, set: (v: T) => void) =>
      make("label", { class: "setting" }, make("b", {}, label), make("span", { class: "row" }, ...options.map((option) => {
        const chip = button(names[option], () => {
          set(option);
          saveAccessibilitySettings(access);
          applyAccess(access);
          render();
        });
        chip.setAttribute("aria-pressed", String(option === value));
        return chip;
      })));
    const toggle = (label: string, value: boolean, set: (v: boolean) => void) => {
      const box = make("input", { type: "checkbox" }) as HTMLInputElement;
      box.checked = value;
      box.addEventListener("change", () => {
        set(box.checked);
        saveAccessibilitySettings(access);
        applyAccess(access);
      });
      return make("label", { class: "setting" }, box, make("b", {}, label));
    };
    into.append(
      choice("Text size", TEXT_SIZES, TEXT_SIZE_LABEL, access.textSize, (v) => (access = { ...access, textSize: v })),
      choice("Motion", MOTION_SETTINGS, MOTION_LABEL, access.motion, (v) => (access = { ...access, motion: v })),
      choice("Panels", PANEL_OPACITIES, PANEL_OPACITY_LABEL, access.panels, (v) => (access = { ...access, panels: v })),
      toggle("High contrast panels", access.highContrast, (v) => (access = { ...access, highContrast: v })),
      toggle("Easier to read font in the chronicle", access.dyslexiaFont, (v) => (access = { ...access, dyslexiaFont: v })),
      toggle("Big cursor", access.bigCursor, (v) => (access = { ...access, bigCursor: v })),
      toggle("Pause when the window is in the background", access.pauseOnBlur, (v) => (access = { ...access, pauseOnBlur: v })),
      toggle("Count years from the first written records (BW and AW)", countFromWriting, (v) => {
        countFromWriting = v;
        saveYearZero(v, safeStorage());
        applyYearZero();
      }),
      toggle("Speed follows the age until I pick one", access.autoSpeed, (v) => {
        access = { ...access, autoSpeed: v };
        autoLast = null;
      }),
      // 1165: the seeds, settings and year someone needs to see the same world.
      button("Copy a bug report", () => {
        const text = bugReport({ seed: info.seed, settings: info.settings, year: store.year, origin: location.origin + location.pathname.replace(/\/[^/]*$/, ""), agent: navigator.userAgent });
        void navigator.clipboard?.writeText(text).catch(() => download("worldsim-bug-report.txt", text, "text/plain"));
        if (!navigator.clipboard) download("worldsim-bug-report.txt", text, "text/plain");
      }),
    );
  }

  return {
    frame(changes) {
      if (writingYear === null && changes && changes.events.length > 0) {
        writingYear = firstWriting(changes.events);
        if (writingYear !== null) applyYearZero();
      } else if (writingYear === null && changes === null) {
        writingYear = firstWriting(store.events);
        applyYearZero();
      }
      const auto = autoSpeedStep(access.autoSpeed, world.speed(), suggestedSpeed(store.civs.values()), autoLast);
      autoLast = auto.last;
      if (auto.off) {
        access = { ...access, autoSpeed: false };
        saveAccessibilitySettings(access);
      }
      if (auto.speed !== null) world.setSpeed(auto.speed);
      if (albumOn && store.year % 100 === 0 && store.year !== albumYear) {
        albumYear = store.year;
        const year = store.year;
        void world.map.picture(true).then(async (blob) => {
          if (!blob) return;
          const picture = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.readAsDataURL(blob);
          });
          album = addPage(album, { year, picture, caption: `${formatYear(year)}: ${store.realms().slice(0, 3).map((r) => r.name).join(", ") || "no realms yet"}` });
          if (open && section === "share") render();
        });
      }
      if (open && (section === "heat" || section === "languages" || section === "cities") && store.year % 25 === 0) render();
      if (heat && store.year % 25 === 0) drawHeat();
    },
    key(key) {
      if (key !== "x") return false;
      if (open) world.panels.close();
      else show();
      return true;
    },
  };
}

/** Puts the reading settings on the page root, where the style sheet reads them. */
function applyAccess(settings: AccessibilitySettings): void {
  const root = document.documentElement;
  for (const [name, value] of Object.entries(rootAttributes(settings))) root.setAttribute(name, value);
  for (const name of ["--ui-text-scale", "--panel-opacity", "--chronicle-font", "--canvas", "--surface", "--surface-raised", "--border", "--text-primary", "--text-secondary", "--text-muted", "--brass"]) {
    root.style.removeProperty(name);
  }
  for (const [name, value] of Object.entries(cssVariables(settings))) root.style.setProperty(name, value);
}

function safeStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
