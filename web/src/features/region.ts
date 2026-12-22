import type { Feature, View, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { dot, make, refill } from "../ui/dom";
import { eventIcon, sparkline } from "../ui/icons";
import { civColor, eventText, formatPeople } from "../ui/text";
import { formatYear } from "../year";
import { FERTILITY_WORDS, fertilitySteps } from "./map-modes-data";
import { addNote, loadNotes, notesForRegion, removeNote, saveNotes } from "./watch-notes";
import { BIOME_NAMES, droughtIndex, RegionPeople, regionBiome, regionEvents, stateWords, weatherByCentury } from "./region-logic";

const SITE_WORDS = ["ruin", "wonder", "temple", "wall", "canal", "dam", "volcano", "crater", "dig", "monument", "launch pad", "satellite", "station", "moon base", "Mars colony", "colony ship"];

/** 0937, 0116: one piece of land up close: who holds it, who lives there, what troubles it and what happened here. */
export function setUp(world: World): Feature {
  const { store, info, cells } = world;
  const { panel, heading, body } = world.panels.make("region-panel", "Land");
  const fertility = fertilitySteps(info.regions, info.regionCount);
  const biomes = new Map<number, number>();
  let current = 0;
  let view: View | null = null;
  let drawnYear = Number.NaN;
  // 0912: a note being typed survives the panel being drawn again.
  let draft = "";
  // 0160: what the open region yields, asked of the core when it opens and now and then after.
  let goods: string[] = [];
  let goodsFor = 0;
  let goodsYear = Number.NaN;
  function askGoods(region: number, year: number): void {
    goodsYear = year;
    void world.askRegionGoods(region).then((list) => {
      if (region !== current) return;
      const changed = goodsFor !== region || list.join() !== goods.join();
      goods = list;
      goodsFor = region;
      if (changed) fill();
    });
  }
  // 0182: the people of every region over time, for the graph.
  const peopleLog = new RegionPeople();

  function fill(): void {
    const place = info.regions[current - 1];
    if (!place || !view) return;
    drawnYear = view.year;
    heading.textContent = place.name;
    const lands = view.lands;
    const owner = store.civs.get(lands.owner[current] ?? 0);
    const faith = store.faiths.get(lands.faith[current] ?? 0);
    const folk = store.folks.get(lands.folk[current] ?? 0);
    let biome = biomes.get(current);
    if (biome === undefined) biomes.set(current, (biome = regionBiome(cells.cellRegion, cells.biome, current)));
    const trouble = stateWords(lands.state[current] ?? 0);
    const drought = droughtIndex(store.events, current, view.year);
    const facts: HTMLElement[] = [make("dt", {}, "Land"), make("dd", {}, BIOME_NAMES[biome] ?? "Unknown")];
    const step = fertility[current] ?? 0;
    if (step > 0) facts.push(make("dt", {}, "Soil"), make("dd", {}, FERTILITY_WORDS[step - 1]!));
    const held = make("dd", {}, owner ? dot(civColor(owner)) : "", owner?.name ?? "No one");
    if (owner) {
      const open = make("button", { type: "button", class: "link" }, "Open");
      open.addEventListener("click", () => world.openCiv(owner.id));
      held.append(" ", open);
    }
    facts.push(make("dt", {}, "Held by"), held);
    facts.push(make("dt", {}, "People"), make("dd", {}, formatPeople(lands.population[current] ?? 0)));
    if (folk) facts.push(make("dt", {}, "Folk"), make("dd", {}, dot(CIV_COLORS[folk.color]?.[0] ?? CIV_COLORS[0]![0]), folk.name));
    if (faith) facts.push(make("dt", {}, "Faith"), make("dd", {}, dot(CIV_COLORS[faith.color]?.[0] ?? CIV_COLORS[0]![0]), faith.name));
    facts.push(make("dt", {}, "Now"), make("dd", {}, trouble ?? "Quiet"));
    facts.push(make("dt", {}, "Droughts"), make("dd", {}, drought.word));
    if (goodsFor === current && goods.length > 0) facts.push(make("dt", {}, "Yields"), make("dd", {}, goods.join(", ")));
    const weather = weatherByCentury(store.events, current, view.year);
    const sites = [...store.sites.values()].filter((s) => s.region === current && s.builtYear <= view!.year).slice(-8);
    const events = regionEvents(store.events, current, view.year);
    // 0912: the watcher's own notes on this place.
    const region = current;
    const mine = notesForRegion(loadNotes(info.seed), region);
    const noteText = make("textarea", { rows: "2", maxlength: "500", "aria-label": `Your note on ${place.name}`, placeholder: "What you noticed here" }) as HTMLTextAreaElement;
    noteText.value = draft;
    noteText.addEventListener("input", () => (draft = noteText.value));
    const addHere = make("button", { type: "button", class: "chip" }, "Add a note about this place");
    addHere.addEventListener("click", () => {
      if (!noteText.value.trim()) return;
      saveNotes(info.seed, addNote(loadNotes(info.seed), { text: noteText.value, region, year: view?.year ?? null }));
      draft = "";
      fill();
    });
    const notesBlock = [
      make("h3", {}, "My notes"),
      ...mine.map((note) => {
        const drop = make("button", { type: "button", class: "link" }, "Delete");
        drop.addEventListener("click", () => {
          saveNotes(info.seed, removeNote(loadNotes(info.seed), note.id));
          fill();
        });
        return make("p", { class: "note" }, make("small", {}, note.year !== null ? formatYear(note.year) : ""), ` ${note.text} `, drop);
      }),
      noteText,
      addHere,
    ];
    refill(
      body,
      make("dl", { class: "city-facts" }, ...facts),
      ...(() => {
        const { years, people } = peopleLog.series(current);
        return people.length >= 3 && people.some((n) => n > 0)
          ? [make("h3", {}, `People since ${formatYear(years[0]!)}`), sparkline(people, `People of ${place.name} from ${formatYear(years[0]!)} to ${formatYear(years.at(-1)!)}`)]
          : [];
      })(),
      ...(weather.some((n) => n > 0) ? [make("h3", {}, "Hard weather, century by century"), sparkline(weather, `Droughts, frosts and floods in ${place.name} in each of the last ten centuries`)] : []),
      ...(sites.length
        ? [make("h3", {}, "Places here"), make("ul", { class: "city-list" }, ...sites.map((s) => make("li", {}, make("div", { class: "city-owner" }, `${s.name}, a ${SITE_WORDS[s.kind] ?? "site"}${s.endedYear !== null && s.endedYear <= view!.year ? ", now gone" : ""}`, make("time", {}, formatYear(s.builtYear))))))]
        : []),
      ...(events.length
        ? [
            make("h3", {}, "What happened here"),
            make(
              "ul",
              { class: "city-list" },
              ...events.map((e) => {
                const button = make("button", { type: "button", class: "city-event" }, eventIcon(e.type), eventText(e.text), make("time", {}, formatYear(e.year)));
                button.addEventListener("click", () => world.showEvent(e));
                return make("li", {}, button);
              }),
            ),
          ]
        : [make("p", { class: "caption" }, "Nothing written down has happened here yet.")]),
      ...notesBlock,
    );
  }

  world.openRegion = (region: number): void => {
    if (!info.regions[region - 1]) return;
    if (region !== current) draft = "";
    current = region;
    world.panels.open(panel, () => {
      current = 0;
    });
    fill();
    askGoods(region, view?.year ?? 0);
    body.focus({ preventScroll: true });
  };

  return {
    frame(_changes, now) {
      if (now.live) peopleLog.record(now.year, now.lands.population);
    },
    draw(next) {
      view = next;
      // Not while the watcher is typing a note: drawing again would take the cursor away.
      const typing = document.activeElement instanceof HTMLTextAreaElement && body.contains(document.activeElement);
      if (current && !typing && next.year !== drawnYear && next.year % 5 === 0) fill();
      if (current && next.live && Math.abs(next.year - goodsYear) >= 50) askGoods(current, next.year);
    },
  };
}
