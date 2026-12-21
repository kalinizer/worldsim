import type { CityDetail, Settlement } from "../contract";
import type { Feature, World } from "../feature";
import { CIV_COLORS } from "../map/palette";
import { dot, make, refill } from "../ui/dom";
import { goodIcon } from "../ui/goods-icons";
import { eventIcon, sparkline } from "../ui/icons";
import { eventText, formatPeople, SIZES } from "../ui/text";
import { formatYear } from "../year";
import { orbitPoint } from "./orbit-logic";
import { ZOOMS } from "../map/camera";
import "./city.css";
import { paintTown, type TownColors } from "./city-paint";
import { H, planTown, W, type Plan } from "./city-plan";
import { lifeView } from "./city-life";
import { abandonedText, builtThisCentury, builtYearText, disastersAt, drawnAge, formerNamesText, founderText, foundingLegend, holdings, lookKey, ownerStrip, yearsText } from "./city-text";

/** One settlement up close, with its streets and its story. */
export function setUp(world: World): Feature {
  const { panel, heading, body } = world.panels.make("city-panel", "Settlement");
  const canvas = make("canvas", { class: "city-picture", width: String(W), height: String(H), role: "img" });
  const context = canvas.getContext("2d");
  const text = make("div", { class: "city-text" });
  body.append(canvas, text);
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const life = lifeView(world);
  let current: number | null = null;
  let detail: CityDetail | null = null;
  let key = "";
  let frame = 0;
  let plan: Plan | null = null;
  let planKey = "";
  let asking = false;
  let last = 0;
  let timer: ReturnType<typeof setInterval> | null = null;

  const settlement = (): Settlement | undefined => (current === null ? undefined : world.store.settlements.get(current));

  const colors = (s: Settlement): TownColors => {
    const civ = world.store.civs.get(s.civ);
    const [color, dark] = CIV_COLORS[civ?.color ?? 0] ?? CIV_COLORS[0]!;
    const faith = detail ? world.store.faiths.get(detail.faith) : undefined;
    const [faithColor, faithDark] = CIV_COLORS[faith?.color ?? civ?.color ?? 0] ?? CIV_COLORS[0]!;
    const town = { civ: color, civDark: dark, faith: faithColor, faithDark };
    if (!detail) return town;
    // The same book of styles as the map, so both show the same houses.
    const { code, style, letters } = world.map.builders.look(detail.folk || civ?.folk || 0, detail.biome, s.id % 3, civ?.age ?? 0);
    const holy = world.map.builders.faith(detail.faith);
    return { ...town, built: { key: `${code} ${holy?.code ?? ""}`, style, letters, faith: holy?.style ?? null } };
  };

  const draw = (): void => {
    const s = settlement();
    if (!s || !context) return;
    const age = drawnAge(world.store.civs.get(s.civ));
    const input = { id: s.id, size: Math.max(0, Math.min(7, s.size)), age, river: detail?.river ?? false, coast: detail?.coast ?? false, biome: detail?.biome ?? 2 };
    const id = JSON.stringify(input);
    if (plan === null || planKey !== id) {
      plan = planTown(input);
      planKey = id;
    }
    const picture = paintTown(input, colors(s), { frame, ruined: s.endedYear !== null, owners: detail?.owners.length ?? 1, population: s.population }, plan);
    context.putImageData(new ImageData(picture.pixels, picture.w, picture.h), 0, 0);
    canvas.setAttribute("aria-label", `${s.name}, a ${SIZES[s.size]?.toLowerCase() ?? "settlement"} seen from above`);
  };

  const fill = (): void => {
    const s = settlement();
    if (!s) return;
    const civ = world.store.civs.get(s.civ);
    heading.textContent = s.name;
    const ended = abandonedText(s);
    const former = formerNamesText(s.formerNames);
    const faith = detail ? world.store.faiths.get(detail.faith) : undefined;
    const folk = detail ? world.store.folks.get(detail.folk) : undefined;
    // 0233: the oldest holder founded it.
    const first = detail?.owners.length ? detail.owners.reduce((a, b) => (b.sinceYear < a.sinceYear ? b : a)) : undefined;
    const founderName = first ? (world.store.civs.get(first.civ)?.name ?? null) : null;
    const facts: HTMLElement[] = [
      make("dt", {}, "People"),
      make("dd", {}, formatPeople(s.population), s.endedYear === null ? "" : " at its end"),
      make("dt", {}, "Founded"),
      make("dd", {}, eventText(founderText(s.foundedYear, founderName))),
    ];
    if (faith) facts.push(make("dt", {}, "Faith"), make("dd", {}, dot(CIV_COLORS[faith.color]?.[0] ?? CIV_COLORS[0]![0]), faith.name));
    if (folk) facts.push(make("dt", {}, "Folk"), make("dd", {}, dot(CIV_COLORS[folk.color]?.[0] ?? CIV_COLORS[0]![0]), folk.name));
    if (detail?.roles?.length) facts.push(make("dt", {}, "Known as"), make("dd", { class: "city-roles" }, detail.roles.map((r, i) => (i === 0 ? r[0]!.toUpperCase() + r.slice(1) : r)).join(", ")));
    if (detail && detail.goods.length > 0) {
      facts.push(make("dt", {}, "Goods"), make("dd", { class: "city-goods" }, ...detail.goods.map((good) => make("span", {}, ...[goodIcon(good)].filter((icon): icon is HTMLCanvasElement => icon !== null), good))));
    }
    if (detail) life.update(s, detail);
    const owners = detail ? holdings(detail, s).slice().reverse() : [];
    const built = s.endedYear === null ? builtThisCentury(world.store.sites.values(), world.store.projects, s.region, world.store.year) : [];
    const events = detail ? [...detail.events].reverse().slice(0, 40).map((id) => world.store.event(id)).filter((e) => e !== undefined) : [];
    const shown = new Set(events.map((event) => event.id));
    const disasters = disastersAt(world.store.events, s.region).filter((event) => !shown.has(event.id));
    refill(
      text,
      make("p", { class: `city-kicker${ended ? " ended" : ""}` }, ended ?? `${SIZES[s.size] ?? "Settlement"} of ${civ?.name ?? "no one"}`),
      former ? make("p", { class: "city-former" }, eventText(former)) : null,
      detail ? make("p", { class: "city-legend" }, eventText(foundingLegend(s, founderName, folk?.name ?? null))) : null,
      make("dl", { class: "city-facts" }, ...facts),
      detail && detail.populationHistory.length > 1 ? make("div", {}, make("h3", {}, "People over time"), sparkline(detail.populationHistory, `Population of ${s.name} over time`)) : null,
      detail ? life.element : null,
      built.length > 0 ? make("h3", {}, "Built this century") : null,
      built.length > 0
        ? make(
            "ul",
            { class: "city-list city-built" },
            ...built.map((thing) =>
              make(
                "li",
                {},
                make("div", { class: "city-owner" }, `${thing.name}, a ${thing.word}`, make("time", {}, builtYearText(thing))),
                thing.progress === undefined ? null : make("progress", { class: "city-progress", max: "100", value: String(Math.round(thing.progress * 100)), "aria-label": `${thing.name} is ${Math.round(thing.progress * 100)} percent built` }),
              ),
            ),
          )
        : null,
      owners.length > 0 ? make("h3", {}, owners.length === 1 ? "Held by" : "Held by, newest first") : null,
      owners.length > 1
        ? make(
            "div",
            { class: "city-strip", role: "img", "aria-label": "Who held the town over time, oldest on the left" },
            ...ownerStrip(owners.slice().reverse(), world.store.year).map((part) => {
              const holder = world.store.civs.get(part.civ);
              return make("span", { style: `flex: ${part.share.toFixed(4)}; background: ${CIV_COLORS[holder?.color ?? 0]?.[0] ?? CIV_COLORS[0]![0]}`, title: holder?.name ?? "Unknown" });
            }),
          )
        : null,
      owners.length > 0
        ? make(
            "ul",
            { class: "city-list" },
            ...owners.map((owner) => {
              const holder = world.store.civs.get(owner.civ);
              return make("li", {}, make("div", { class: "city-owner" }, dot(CIV_COLORS[holder?.color ?? 0]?.[0] ?? CIV_COLORS[0]![0]), holder?.name ?? "Unknown", make("time", {}, yearsText(owner))));
            }),
          )
        : null,
      events.length > 0 ? make("h3", {}, "Events") : null,
      events.length > 0
        ? make(
            "ul",
            { class: "city-list" },
            ...events.map((event) => {
              const button = make("button", { type: "button", class: "city-event", "data-key": `e${event.id}` }, eventIcon(event.type), eventText(event.text), make("time", {}, formatYear(event.year)));
              button.addEventListener("click", () => world.showEvent(event));
              return make("li", {}, button);
            }),
          )
        : null,
      disasters.length > 0 ? make("h3", {}, "Disasters here") : null,
      disasters.length > 0
        ? make(
            "ul",
            { class: "city-list" },
            ...disasters.map((event) => {
              const button = make("button", { type: "button", class: "city-event", "data-key": `d${event.id}` }, eventIcon(event.type), eventText(event.text), make("time", {}, formatYear(event.year)));
              button.addEventListener("click", () => world.showEvent(event));
              return make("li", {}, button);
            }),
          )
        : null,
      s && s.endedYear === null && !still
        ? (() => {
            const button = make("button", { type: "button", class: "city-open", "data-key": "orbit" }, "Circle around it");
            button.addEventListener("click", () => orbit(s.x, s.y));
            return button;
          })()
        : null,
      civ
        ? (() => {
            const button = make("button", { type: "button", class: "city-open", "data-key": "civ" }, `Open ${civ.name}`);
            button.addEventListener("click", () => world.openCiv(civ.id));
            return button;
          })()
        : null,
    );
  };

  const refresh = async (): Promise<void> => {
    if (current === null || asking) return;
    asking = true;
    const asked = current;
    const answer = await world.askCity(asked);
    asking = false;
    if (current !== asked) return;
    detail = answer;
    fill();
    const s = settlement();
    const next = s ? lookKey(s, drawnAge(world.store.civs.get(s.civ)), detail?.owners.length ?? 1) + (detail ? `|${detail.biome}|${detail.folk}|${detail.faith}` : "") : "";
    if (next !== key) {
      key = next;
      draw();
    }
  };

  // 0927: the camera zooms in and circles the city slowly until the watcher touches anything.
  let orbiting = 0;
  const endOrbit = (): void => {
    orbiting++;
  };
  for (const type of ["pointerdown", "wheel", "keydown"] as const) window.addEventListener(type, endOrbit, { passive: true });
  function orbit(x: number, y: number): void {
    const id = ++orbiting;
    for (let step = 0; step < 4 && world.map.camera.zoom < ZOOMS.at(-1)!; step++) world.map.zoomBy(1);
    let start = -1;
    world.map.animate((now) => {
      if (id !== orbiting) return false;
      if (start < 0) start = now;
      const at = orbitPoint(x, y, now - start);
      world.map.centerOn(at.x, at.y);
      return true;
    });
  }

  const stop = (): void => {
    endOrbit();
    if (timer !== null) clearInterval(timer);
    timer = null;
    current = null;
    detail = null;
  };

  world.openCity = (id: number): void => {
    if (!world.store.settlements.has(id)) return;
    current = id;
    detail = null;
    key = "";
    frame = 0;
    plan = null;
    world.panels.open(panel, stop);
    current = id;
    fill();
    draw();
    void refresh();
    if (timer !== null) clearInterval(timer);
    const s = settlement();
    if (!still) {
      timer = setInterval(() => {
        if (s?.endedYear !== null && settlement()?.endedYear !== null) return;
        frame++;
        draw();
      }, 167);
    }
    body.focus({ preventScroll: true });
    body.scrollTop = 0;
  };

  return {
    frame() {
      if (current === null) return;
      const now = performance.now();
      if (now - last < 500) return;
      last = now;
      void refresh();
    },
  };
}
