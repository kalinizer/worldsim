import type { HistoryEvent, Stat } from "../contract";
import type { Feature, World } from "../feature";
import { WAR } from "../map/palette";
import { make } from "../ui/dom";
import { AGES, civColor, formatPeople, plainText, plural } from "../ui/text";
import { centuryOf, formatCentury, formatYear } from "../year";
import {
  ageGapText,
  ageRuns,
  areaPath,
  keyFigures,
  linearScale,
  linePath,
  logScale,
  logTicks,
  nearest,
  niceTicks,
  Rivals,
  spread,
  spreadTimes,
  useLog,
  warsPerCentury,
  windowOf,
  type AgeRun,
  type Scale,
} from "./graphs-math";
import { EXPORT_NAMES, exportText, saveFile, type ExportPick } from "./stats-csv";
import "./graphs.css";

const ICON = "M3 3v12h12M5.5 11.5l3-3.5 2.5 2L15 5.5";
const NS = "http://www.w3.org/2000/svg";
const LEFT = 46;
const RIGHT = 104;
const TOP = 6;
const HEIGHT = 112;
const BOTTOM = HEIGHT - 18;
const PERIODS: readonly { label: string; span: number | null }[] = [
  { label: "All", span: null },
  { label: "Last 1,000 years", span: 1000 },
  { label: "Last 300 years", span: 300 },
];
const RIVAL_YEARS = 600;
const SOLID = ["", "6 3", "2 3"];

function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: Node[]): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...kids);
  return node;
}

function plain(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1000) return formatPeople(Math.round(value));
  return String(Math.round(value * 10) / 10);
}

/** Short axis labels: 500k, 1.5M. */
function compact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${+(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${+(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${+(value / 1e3).toFixed(1)}k`;
  return String(Math.round(value * 10) / 10);
}

function signed(value: number): string {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${plain(Math.abs(value))}`;
}

/** "First 1,200 in 2990 BCE. Highest ... Latest ..." */
export function describe(years: readonly number[], values: readonly number[], format: (value: number) => string): string {
  let first = -1;
  let high = -1;
  let last = -1;
  for (let i = 0; i < values.length; i++) {
    if (Number.isNaN(values[i]!)) continue;
    if (first < 0) first = i;
    if (high < 0 || values[i]! > values[high]!) high = i;
    last = i;
  }
  if (first < 0) return "No data yet.";
  const at = (i: number): string => `${format(values[i]!)} in ${formatYear(years[i]!)}`;
  return `First ${at(first)}. Highest ${at(high)}. Latest ${at(last)}.`;
}

interface Context {
  width: number;
  /** The decades shown. */
  stats: Stat[];
  /** The years the shared time axis covers. */
  years: [number, number];
  ages: AgeRun[];
  epochs: HistoryEvent[];
}

/** One chart: a title, a value line and an SVG. Its nodes are made once and only their attributes change. */
class Chart {
  readonly el: HTMLElement;
  readonly svg: SVGSVGElement;
  readonly value = make("span", { class: "gr-value" });
  readonly note = make("span", { class: "gr-note" });
  readonly series = s("g");
  readonly years: [number, number] = [0, 1];
  readonly #bands = s("path", { class: "gr-band" });
  readonly #epochs = s("path", { class: "gr-epoch" });
  readonly #grid = s("path", { class: "gr-grid" });
  readonly #yText = Array.from({ length: 5 }, () => s("text", { class: "gr-tick", "text-anchor": "end" }));
  readonly #xText = Array.from({ length: 6 }, () => s("text", { class: "gr-tick", "text-anchor": "middle", y: String(HEIGHT - 4) }));
  readonly #labels = Array.from({ length: 5 }, () => s("text", { class: "gr-label" }));
  readonly #cross = s("line", { class: "gr-cross", y1: String(TOP), y2: String(BOTTOM), visibility: "hidden" });
  readonly #desc = s("desc", { id: "" });
  width = 0;

  constructor(
    readonly id: string,
    title: string,
  ) {
    const label = s("title", { id: `${id}-t` }, document.createTextNode(title));
    this.#desc.id = `${id}-d`;
    this.svg = s(
      "svg",
      { class: "gr-svg", role: "img", tabindex: "0", "aria-labelledby": `${id}-t ${id}-d`, height: String(HEIGHT) },
      label,
      this.#desc,
      this.#bands,
      this.#epochs,
      this.#grid,
      ...this.#yText,
      ...this.#xText,
      this.series,
      ...this.#labels,
      this.#cross,
    );
    this.el = make("figure", { class: "gr-chart" }, make("div", { class: "gr-head" }, make("h3", {}, title), this.value), this.note, this.svg);
  }

  x(year: number): number {
    const [from, to] = this.years;
    const left = LEFT;
    const right = this.width - RIGHT;
    return to === from ? (left + right) / 2 : left + ((year - from) / (to - from)) * (right - left);
  }

  /** Sets up the background and the y axis. Returns the y scale. */
  begin(context: Context, years: [number, number], low: number, high: number, log: boolean, format: (value: number) => string): Scale {
    this.width = context.width;
    this.years[0] = years[0];
    this.years[1] = years[1];
    this.svg.setAttribute("width", String(context.width));
    this.svg.setAttribute("viewBox", `0 0 ${context.width} ${HEIGHT}`);
    const ticks = log ? logTicks(low, high) : niceTicks(low, high, 4);
    const sy = (log ? logScale : linearScale)(ticks.min, ticks.max, BOTTOM, TOP);
    const edge = context.width - RIGHT;
    let grid = "";
    this.#yText.forEach((node, i) => {
      const tick = ticks.ticks[i];
      node.style.display = tick === undefined ? "none" : "";
      if (tick === undefined) return;
      const y = Math.round(sy(tick)) + 0.5;
      grid += `M${LEFT} ${y}H${edge}`;
      node.setAttribute("x", String(LEFT - 6));
      node.setAttribute("y", String(y + 3.5));
      node.textContent = format(tick);
    });
    this.#grid.setAttribute("d", grid);
    const xTicks = niceTicks(years[0], years[1], 5).ticks.filter((year) => year >= years[0] && year <= years[1]);
    this.#xText.forEach((node, i) => {
      const year = xTicks[i];
      node.style.display = year === undefined ? "none" : "";
      if (year === undefined) return;
      node.setAttribute("x", String(Math.round(this.x(year))));
      node.textContent = formatYear(year);
    });
    let bands = "";
    context.ages.forEach((run, i) => {
      if (i % 2 === 0) return;
      const a = Math.max(LEFT, Math.min(edge, this.x(run.from)));
      const b = Math.max(LEFT, Math.min(edge, this.x(run.to)));
      if (b > a) bands += `M${a.toFixed(1)} ${TOP}H${b.toFixed(1)}V${BOTTOM}H${a.toFixed(1)}z`;
    });
    this.#bands.setAttribute("d", bands);
    let epochs = "";
    for (const event of context.epochs) {
      if (event.year < years[0] || event.year > years[1]) continue;
      const x = Math.round(this.x(event.year)) + 0.5;
      epochs += `M${x} ${TOP}V${BOTTOM}`;
    }
    this.#epochs.setAttribute("d", epochs);
    return sy;
  }

  /** A direct label in the right margin or beside a line. */
  label(slot: number, text: string, x: number, y: number, color: string, anchor: "start" | "end" = "start"): void {
    const node = this.#labels[slot];
    if (!node) return;
    node.style.display = "";
    node.setAttribute("x", String(x));
    node.setAttribute("y", String(y + 3.5));
    node.setAttribute("text-anchor", anchor);
    node.style.fill = color;
    node.textContent = text;
  }

  hideLabels(from: number): void {
    for (let i = from; i < this.#labels.length; i++) this.#labels[i]!.style.display = "none";
  }

  describe(text: string): void {
    this.#desc.textContent = text;
  }

  cross(year: number | null): void {
    const inside = year !== null && year >= this.years[0] && year <= this.years[1];
    this.#cross.setAttribute("visibility", inside ? "visible" : "hidden");
    if (!inside) return;
    const x = Math.round(this.x(year)) + 0.5;
    this.#cross.setAttribute("x1", String(x));
    this.#cross.setAttribute("x2", String(x));
  }
}

export function setUp(world: World): Feature {
  const { store } = world;
  const rivals = new Rivals();
  const epochs: HistoryEvent[] = [];
  let scanned = 0;
  let recorded = Number.NaN;
  let open = false;
  let span: number | null = null;
  let lastDraw = -1e9;
  let cursor: number | null = null;
  let stats: Stat[] = [];
  let rivalRows: ReturnType<Rivals["series"]> = { years: [], ids: [], values: [] };

  const tool = world.addTool("Graphs", "g", ICON, () => (open ? world.panels.close() : show()));
  const { panel, body } = world.panels.make("graphs-panel", "The world in numbers");

  // Key figures
  const figures = make("div", { class: "gr-figures" });
  const card = (label: string): { el: HTMLElement; value: HTMLElement; sub: HTMLElement; button: HTMLButtonElement } => {
    const value = make("span", { class: "gr-fig-value" });
    const sub = make("span", { class: "gr-fig-sub" });
    const button = make("button", { type: "button", class: "gr-fig", disabled: true }, make("span", { class: "gr-fig-label" }, label), value, sub);
    figures.append(button);
    return { el: button, value, sub, button };
  };
  const people = card("People alive now");
  const ever = card("Civilizations ever");
  const longest = card("Longest-lived civ");
  const biggest = card("Biggest city now");
  const deadliest = card("Deadliest century");
  let openLongest = 0;
  let openBiggest = 0;
  longest.button.addEventListener("click", () => openLongest && world.openCiv(openLongest));
  biggest.button.addEventListener("click", () => openBiggest && world.openCity(openBiggest));

  // Period switch and year readout
  const periodButtons = PERIODS.map((period) => {
    const button = make("button", { type: "button", class: "gr-period", "aria-pressed": String(period.span === span) }, period.label);
    button.addEventListener("click", () => {
      span = period.span;
      periodButtons.forEach((other, i) => other.setAttribute("aria-pressed", String(PERIODS[i]!.span === span)));
      draw(true);
    });
    return button;
  });
  const readout = make("span", { class: "gr-year", "aria-live": "off" });
  // CSV export of the world's history: the readings and every civ, living and dead.
  const exports: readonly { pick: ExportPick; label: string; title: string }[] = [
    { pick: "stats", label: "World stats (CSV)", title: "Save the world's totals per decade as a CSV file" },
    { pick: "civs", label: "Civilizations (CSV)", title: "Save every civilization, living and dead, as a CSV file" },
  ];
  const downloads = exports.map(({ pick, label, title }) => {
    const button = make("button", { type: "button", class: "gr-period gr-export", title, "data-export": pick }, label);
    button.addEventListener("click", () => saveFile(EXPORT_NAMES[pick], exportText(store, pick)));
    return button;
  });
  const controls = make(
    "div",
    { class: "gr-controls" },
    make("div", { class: "gr-periods", role: "group", "aria-label": "Period" }, ...periodButtons),
    make("div", { class: "gr-actions" }, readout, ...downloads),
  );

  // Age names and epoch ticks across the top
  const stripCross = s("line", { class: "gr-cross", y1: "0", y2: "44", visibility: "hidden" });
  const ageNames = Array.from({ length: 8 }, () => s("text", { class: "gr-age" }));
  const ageEdges = s("path", { class: "gr-edge" });
  const epochPool: SVGGElement[] = [];
  const epochLayer = s("g");
  const strip = s("svg", { class: "gr-svg gr-strip", role: "group", "aria-label": "Ages and turning points of the world", height: "44" }, ageEdges, ...ageNames, epochLayer, stripCross);
  const tip = make("div", { class: "gr-tip", role: "tooltip", hidden: true });

  const charts = {
    population: new Chart("gr-pop", "World population"),
    wars: new Chart("gr-war", "Wars per century"),
    plague: new Chart("gr-plague", "Deaths from sickness, per decade"),
    gap: new Chart("gr-gap", "Wealth per head: richest and poorest civilization"),
    civs: new Chart("gr-civs", "Number of civilizations"),
    settlements: new Chart("gr-set", "Number of settlements"),
    age: new Chart("gr-age", "Furthest age reached"),
    temperature: new Chart("gr-temp", "Temperature, compared with the usual"),
    rivals: new Chart("gr-top", "The five biggest civilizations, last 600 years"),
  };
  const list = Object.values(charts);

  const popLine = s("path", { class: "gr-line gr-pop" });
  charts.population.series.append(popLine);
  const warBars = s("path", { class: "gr-bars" });
  charts.wars.series.append(warBars);
  // 0774: plague dead, one bar per decade.
  const plagueBars = s("path", { class: "gr-bars gr-plague" });
  charts.plague.series.append(plagueBars);
  const gapFill = s("path", { class: "gr-fill" });
  const richLine = s("path", { class: "gr-line gr-rich" });
  const poorLine = s("path", { class: "gr-line gr-poor" });
  charts.gap.series.append(gapFill, richLine, poorLine);
  const civLine = s("path", { class: "gr-line gr-civ" });
  charts.civs.series.append(civLine);
  const setLine = s("path", { class: "gr-line gr-set" });
  charts.settlements.series.append(setLine);
  const ageLine = s("path", { class: "gr-line gr-age" });
  // 0400: the realm furthest behind, so the space between the lines is the technology gap.
  const lagLine = s("path", { class: "gr-line gr-lag" });
  charts.age.series.append(lagLine, ageLine);
  const clipUp = s("clipPath", { id: "gr-up" }, s("rect"));
  const clipDown = s("clipPath", { id: "gr-down" }, s("rect"));
  const warm = s("path", { class: "gr-warm", "clip-path": "url(#gr-up)" });
  const cold = s("path", { class: "gr-cold", "clip-path": "url(#gr-down)" });
  const zero = s("path", { class: "gr-zero" });
  const tempLine = s("path", { class: "gr-line gr-temp" });
  charts.temperature.series.append(clipUp, clipDown, warm, cold, zero, tempLine);
  const rivalLines = Array.from({ length: 5 }, () => s("path", { class: "gr-line gr-rival" }));
  charts.rivals.series.append(...rivalLines);

  // 0398: how fast each discovery spread, one bar per idea.
  const spreadList = make("ol", { class: "gr-spread" });
  const spreadBox = make("figure", { class: "gr-chart gr-spreadbox", hidden: true }, make("div", { class: "gr-head" }, make("h3", {}, "How fast ideas spread, first realm to third")), spreadList);
  let spreadKey = "";
  function drawSpread(): void {
    const rows = spreadTimes(store.events);
    const key = rows.map((r) => `${r.skill}:${r.years}`).join("|");
    if (key === spreadKey) return;
    spreadKey = key;
    spreadBox.hidden = rows.length === 0;
    const longest = Math.max(1, ...rows.map((r) => r.years ?? 0));
    spreadList.replaceChildren(
      ...rows.map((row) => {
        const width = row.years === null ? 0 : Math.max(2, Math.round((row.years / longest) * 100));
        return make(
          "li",
          { title: `First learned in ${formatYear(row.first)}` },
          make("span", { class: "gr-spread-name" }, row.skill),
          make("span", { class: "gr-spread-bar", "aria-hidden": "true" }, make("span", { style: `width: ${width}%` })),
          make("span", { class: "gr-spread-years" }, row.years === null ? "still spreading" : `${row.years} years`),
        );
      }),
    );
  }

  const wrap = make("div", { class: "gr-wrap" }, controls, make("div", { class: "gr-stripbox" }, strip, tip), ...list.map((chart) => chart.el), spreadBox);
  body.append(figures, wrap);
  panel.id = "graphs-panel";

  function scanEvents(): void {
    for (; scanned < store.events.length; scanned++) {
      const event = store.events[scanned]!;
      if (event.epoch) epochs.push(event);
    }
  }

  function record(): void {
    const last = store.stats[store.stats.length - 1];
    if (!last || last.year === recorded) return;
    recorded = last.year;
    rivals.record(last.year, store.realms());
  }

  function showTip(node: SVGGElement): void {
    const event = store.event(Number(node.dataset.event));
    if (!event) return;
    tip.replaceChildren(make("strong", {}, formatYear(event.year)), ` ${plainText(event.text)}`);
    tip.hidden = false;
    const box = wrap.getBoundingClientRect();
    const at = node.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, at.left - box.left + at.width / 2 - half))}px`;
  }

  function epochNode(i: number): SVGGElement {
    let node = epochPool[i];
    if (node) return node;
    node = s("g", { class: "gr-tick-event", role: "button", tabindex: "0" }, s("rect", { x: "-8", y: "26", width: "16", height: "16", fill: "transparent" }), s("path", { d: "M0 29l4 5-4 5-4-5z" }));
    node.addEventListener("pointerenter", () => showTip(node));
    node.addEventListener("focus", () => showTip(node));
    node.addEventListener("pointerleave", () => (tip.hidden = true));
    node.addEventListener("blur", () => (tip.hidden = true));
    const go = (): void => {
      const event = store.event(Number(node.dataset.event));
      if (event) world.showEvent(event);
    };
    node.addEventListener("click", go);
    node.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      go();
    });
    epochPool[i] = node;
    epochLayer.append(node);
    return node;
  }

  function draw(force = false): void {
    if (!open) return;
    const width = Math.max(260, Math.floor(wrap.clientWidth));
    if (width <= 260 && wrap.clientWidth === 0) return;
    lastDraw = performance.now();
    scanEvents();
    drawSpread();
    stats = windowOf(store.stats, span);
    const n = stats.length;
    const firstYear = stats[0]?.year ?? 0;
    const lastYear = stats[n - 1]?.year ?? 0;
    const years: [number, number] = [firstYear, lastYear];
    const ages = ageRuns(stats);
    const shown = epochs.filter((event) => event.year >= firstYear && event.year <= lastYear);
    const context: Context = { width, stats, years, ages, epochs: shown };
    const yearList = stats.map((stat) => stat.year);
    const x = (i: number): number => charts.population.x(stats[i]!.year);
    const right = width - RIGHT + 6;

    // Key figures
    const figs = keyFigures(store.stats, store.civs.values(), store.standing.values(), store.year);
    people.value.textContent = figs.people === null ? "—" : formatPeople(figs.people);
    people.sub.textContent = "in all civilizations and tribes";
    ever.value.textContent = String(figs.ever);
    ever.sub.textContent = figs.ever === 1 ? "has reached chiefdom or higher" : "reached chiefdom or higher";
    openLongest = figs.longest?.civ.id ?? 0;
    longest.button.disabled = !figs.longest;
    longest.value.textContent = figs.longest ? figs.longest.civ.name : "—";
    longest.sub.textContent = figs.longest ? `${plural(figs.longest.years, "year")}${figs.longest.civ.endedYear === null ? ", still standing" : ""}` : "none yet";
    openBiggest = figs.biggest?.id ?? 0;
    biggest.button.disabled = !figs.biggest;
    biggest.value.textContent = figs.biggest ? figs.biggest.name : "—";
    biggest.sub.textContent = figs.biggest ? `${formatPeople(figs.biggest.population)} people` : "none yet";
    deadliest.value.textContent = figs.deadliest ? formatCentury(figs.deadliest.century) : "—";
    deadliest.sub.textContent = figs.deadliest ? `about ${plural(Math.max(1, Math.round(figs.deadliest.total / 10)), "war", "wars")} at any time` : "no wars yet";

    // Strip
    stripSetup(context);

    // Population
    let low = Infinity;
    let high = 0;
    for (const stat of stats) {
      if (stat.population > 0 && stat.population < low) low = stat.population;
      if (stat.population > high) high = stat.population;
    }
    const log = n > 0 && useLog(low, high);
    const popChart = charts.population;
    const popY = popChart.begin(context, years, log ? low : 0, high, log, compact);
    popLine.setAttribute("d", linePath(n, x, (i) => (log && stats[i]!.population <= 0 ? Number.NaN : popY(stats[i]!.population))));
    popChart.note.textContent = log ? "Logarithmic scale: each step up is ten times more people." : "";
    popChart.label(0, "people", right, n ? popY(stats[n - 1]!.population) : TOP, "var(--brass)");
    popChart.hideLabels(1);
    popChart.describe(describe(yearList, stats.map((stat) => stat.population), formatPeople));

    // Wars per century
    const wars = warsPerCentury(stats);
    const warChart = charts.wars;
    let warMax = 0;
    for (const century of wars) warMax = Math.max(warMax, century.total);
    const warY = warChart.begin(context, years, 0, Math.max(warMax, 2), false, plain);
    let bars = "";
    for (const century of wars) {
      if (century.total <= 0) continue;
      const a = warChart.x(Math.max(century.start, firstYear));
      const b = warChart.x(Math.min(century.end, lastYear));
      const left = a + 0.5;
      const w = Math.max(2, b - a - 1);
      bars += `M${left.toFixed(1)} ${warY(0)}V${warY(century.total).toFixed(1)}h${w.toFixed(1)}V${warY(0)}z`;
    }
    warBars.setAttribute("d", bars);
    warChart.note.textContent = "Wars going on, counted once a decade and added up for each century.";
    warChart.hideLabels(0);
    warChart.describe(
      describe(
        wars.map((century) => century.start),
        wars.map((century) => century.total),
        plain,
      ),
    );

    // Deaths from sickness
    const plagueChart = charts.plague;
    const dead = (stat: Stat) => stat.plagueDead ?? 0;
    let deadMax = 0;
    for (const stat of stats) deadMax = Math.max(deadMax, dead(stat));
    const deadY = plagueChart.begin(context, years, 0, Math.max(deadMax, 10), false, compact);
    let deadBars = "";
    for (let i = 0; i < n; i++) {
      const value = dead(stats[i]!);
      if (value > 0) deadBars += `M${(x(i) - 1).toFixed(1)} ${deadY(0)}V${deadY(value).toFixed(1)}h2V${deadY(0)}z`;
    }
    plagueBars.setAttribute("d", deadBars);
    plagueChart.note.textContent = deadMax > 0 ? "People killed by sickness in each decade." : "No sickness has killed anyone yet.";
    plagueChart.hideLabels(0);
    plagueChart.describe(describe(yearList, stats.map(dead), formatPeople));

    // Gap
    const gapChart = charts.gap;
    let gapMax = 0;
    for (const stat of stats) gapMax = Math.max(gapMax, stat.richest, stat.poorest);
    const gapY = gapChart.begin(context, years, 0, gapMax, false, plain);
    richLine.setAttribute("d", linePath(n, x, (i) => gapY(stats[i]!.richest)));
    poorLine.setAttribute("d", linePath(n, x, (i) => gapY(stats[i]!.poorest)));
    gapFill.setAttribute("d", areaPath(n, x, (i) => gapY(stats[i]!.richest), (i) => gapY(stats[i]!.poorest)));
    if (n) {
      const [a, b] = spread([gapY(stats[n - 1]!.richest), gapY(stats[n - 1]!.poorest)], 12, TOP + 4, BOTTOM - 2);
      gapChart.label(0, "richest", right, a!, "var(--brass)");
      gapChart.label(1, "poorest", right, b!, "var(--sky)");
    } else gapChart.hideLabels(0);
    gapChart.hideLabels(2);
    gapChart.note.textContent = "The shaded area is the gap between them.";
    gapChart.describe(`Richest: ${describe(yearList, stats.map((stat) => stat.richest), plain)} Poorest: ${describe(yearList, stats.map((stat) => stat.poorest), plain)}`);

    // Civs and settlements
    for (const [chart, line, pick, name, color] of [
      [charts.civs, civLine, (stat: Stat) => stat.civs, "civs", "var(--brass)"],
      [charts.settlements, setLine, (stat: Stat) => stat.settlements, "settlements", "var(--allied)"],
    ] as const) {
      let top = 0;
      for (const stat of stats) top = Math.max(top, pick(stat));
      const y = chart.begin(context, years, 0, Math.max(top, 2), false, plain);
      line.setAttribute("d", linePath(n, x, (i) => y(pick(stats[i]!))));
      chart.label(0, name, right, n ? y(pick(stats[n - 1]!)) : TOP, color);
      chart.hideLabels(1);
      chart.describe(describe(yearList, stats.map(pick), plain));
    }

    // Furthest age
    const ageChart = charts.age;
    const ageName = (value: number): string => AGES[Math.round(value)] ?? String(value);
    const ageY = ageChart.begin(context, years, 0, AGES.length - 1, false, ageName);
    ageLine.setAttribute("d", linePath(n, x, (i) => ageY(stats[i]!.furthestAge)));
    const lag = (stat: Stat) => stat.laggingAge ?? stat.furthestAge;
    lagLine.setAttribute("d", linePath(n, x, (i) => ageY(lag(stats[i]!))));
    ageChart.label(0, "age", right, n ? ageY(stats[n - 1]!.furthestAge) : TOP, "var(--allied)");
    ageChart.label(1, "behind", right, n ? ageY(lag(stats[n - 1]!)) : TOP, "var(--text-muted)");
    ageChart.hideLabels(2);
    ageChart.note.textContent = "The most advanced age any civilization has reached, and the furthest behind. The space between is the technology gap.";
    ageChart.describe(describe(yearList, stats.map((stat) => stat.furthestAge), ageName));

    // Temperature
    const tempChart = charts.temperature;
    let cool = 0;
    let hot = 0;
    for (const stat of stats) {
      cool = Math.min(cool, stat.temperature);
      hot = Math.max(hot, stat.temperature);
    }
    const tempY = tempChart.begin(context, years, cool, Math.max(hot, cool + 1), false, signed);
    const zeroY = tempY(0);
    const edge = width - RIGHT;
    clipUp.firstElementChild!.setAttribute("x", String(LEFT));
    clipUp.firstElementChild!.setAttribute("y", String(TOP));
    clipUp.firstElementChild!.setAttribute("width", String(Math.max(0, edge - LEFT)));
    clipUp.firstElementChild!.setAttribute("height", String(Math.max(0, zeroY - TOP)));
    clipDown.firstElementChild!.setAttribute("x", String(LEFT));
    clipDown.firstElementChild!.setAttribute("y", String(zeroY));
    clipDown.firstElementChild!.setAttribute("width", String(Math.max(0, edge - LEFT)));
    clipDown.firstElementChild!.setAttribute("height", String(Math.max(0, BOTTOM - zeroY)));
    const tempTop = (i: number): number => tempY(stats[i]!.temperature);
    const area = areaPath(n, x, tempTop, () => zeroY);
    warm.setAttribute("d", area);
    cold.setAttribute("d", area);
    zero.setAttribute("d", `M${LEFT} ${zeroY.toFixed(1)}H${edge}`);
    tempLine.setAttribute("d", linePath(n, x, tempTop));
    tempChart.label(0, "warm", right, TOP + 8, WAR);
    tempChart.label(1, "cold", right, BOTTOM - 4, "var(--sky)");
    tempChart.hideLabels(2);
    tempChart.note.textContent = "";
    tempChart.describe(describe(yearList, stats.map((stat) => stat.temperature), signed));

    // The five biggest civs
    const rivalChart = charts.rivals;
    rivalRows = rivals.series(Math.min(RIVAL_YEARS, span ?? RIVAL_YEARS));
    const rYears = rivalRows.years;
    const ryears: [number, number] = [rYears[0] ?? 0, rYears[rYears.length - 1] ?? 1];
    let rivalMax = 0;
    for (const row of rivalRows.values) for (const v of row) if (v > rivalMax) rivalMax = v;
    const rivalY = rivalChart.begin(context, ryears, 0, Math.max(rivalMax, 10), false, compact);
    const used = new Map<string, number>();
    const ends: { y: number; text: string; color: string; x: number; anchor: "start" | "end" }[] = [];
    rivalLines.forEach((line, k) => {
      const id = rivalRows.ids[k];
      const row = rivalRows.values[k];
      if (id === undefined || !row) {
        line.setAttribute("d", "");
        return;
      }
      const civ = store.civs.get(id);
      const color = civColor(civ);
      const seen = used.get(color) ?? 0;
      used.set(color, seen + 1);
      line.style.stroke = color;
      line.setAttribute("stroke-dasharray", SOLID[seen % SOLID.length]!);
      line.setAttribute("d", linePath(row.length, (i) => rivalChart.x(rYears[i]!), (i) => (Number.isNaN(row[i]!) ? Number.NaN : rivalY(row[i]!))));
      let end = row.length - 1;
      while (end > 0 && Number.isNaN(row[end]!)) end--;
      const still = end === row.length - 1;
      const name = civ?.name ?? `Civ ${id}`;
      ends.push({
        y: rivalY(row[end]!),
        text: `${name.length > 15 ? `${name.slice(0, 14)}…` : name}${seen ? ` (${seen + 1})` : ""}`,
        color,
        x: still ? right : rivalChart.x(rYears[end]!) - 4,
        anchor: still ? "start" : "end",
      });
    });
    const placed = spread(ends.map((e) => e.y), 12, TOP + 4, BOTTOM - 2);
    ends.forEach((e, k) => rivalChart.label(k, e.text, e.x, placed[k]!, e.color, e.anchor));
    rivalChart.hideLabels(ends.length);
    rivalChart.note.textContent = ends.length < 2 ? "Waiting for more than one civilization." : "";
    const leaderRow = rivalRows.values[0] ?? [];
    rivalChart.describe(
      rivalRows.ids.length
        ? `${store.civs.get(rivalRows.ids[0]!)?.name ?? "The biggest civilization"}: ${describe(rYears, leaderRow, formatPeople)}`
        : "No data yet.",
    );

    paintCursor();
    if (force) lastDraw = performance.now();
  }

  function stripSetup(context: Context): void {
    const { width, ages, epochs: shown } = context;
    const chart = charts.population;
    strip.setAttribute("width", String(width));
    strip.setAttribute("viewBox", `0 0 ${width} 44`);
    let edges = "";
    const edge = width - RIGHT;
    ages.forEach((run, i) => {
      const node = ageNames[i];
      const a = Math.max(LEFT, chart.x(run.from));
      const b = Math.min(edge, chart.x(run.to));
      if (i > 0 && a > LEFT) edges += `M${Math.round(a) + 0.5} 0V44`;
      const name = AGES[run.age] ?? `Age ${run.age}`;
      if (!node) return;
      const fits = b - a > name.length * 6 + 8;
      node.style.display = fits ? "" : "none";
      node.setAttribute("x", String(Math.round(a) + 5));
      node.setAttribute("y", "15");
      node.textContent = name;
    });
    for (let i = ages.length; i < ageNames.length; i++) ageNames[i]!.style.display = "none";
    ageEdges.setAttribute("d", edges);
    shown.forEach((event, i) => {
      const node = epochNode(i);
      node.style.display = "";
      node.dataset.event = String(event.id);
      node.setAttribute("transform", `translate(${chart.x(event.year).toFixed(1)} 0)`);
      node.setAttribute("aria-label", `${formatYear(event.year)}: ${plainText(event.text)}`);
    });
    for (let i = shown.length; i < epochPool.length; i++) epochPool[i]!.style.display = "none";
  }

  function paintCursor(): void {
    const index = cursor === null ? -1 : nearest(stats, cursor);
    const at = index < 0 ? stats[stats.length - 1] : stats[index];
    const year = cursor === null ? null : (stats[index]?.year ?? null);
    for (const chart of list) chart.cross(year);
    stripCross.setAttribute("visibility", year === null ? "hidden" : "visible");
    if (year !== null) stripCross.setAttribute("x1", String(Math.round(charts.population.x(year)) + 0.5)), stripCross.setAttribute("x2", String(Math.round(charts.population.x(year)) + 0.5));
    readout.textContent = at ? (year === null ? `Latest: ${formatYear(at.year)}` : formatYear(at.year)) : "No data yet";
    if (!at) {
      for (const chart of list) chart.value.textContent = "";
      return;
    }
    charts.population.value.textContent = `${formatPeople(at.population)} people`;
    charts.wars.value.textContent = `${windowOfCentury(centuryOf(at.year))} in the ${formatCentury(centuryOf(at.year))}`;
    charts.plague.value.textContent = `${formatPeople(at.plagueDead ?? 0)} died of sickness that decade`;
    charts.gap.value.textContent = `richest ${plain(at.richest)} · poorest ${plain(at.poorest)}`;
    charts.civs.value.textContent = String(at.civs);
    charts.settlements.value.textContent = String(at.settlements);
    charts.age.value.textContent = ageGapText(at.furthestAge, at.laggingAge ?? at.furthestAge);
    charts.temperature.value.textContent = signed(at.temperature);
    const row = nearest(rivalRows.years.map((y) => ({ year: y }) as Stat), at.year);
    const lead = row < 0 ? undefined : rivalRows.values.map((values, k) => ({ id: rivalRows.ids[k]!, v: values[row]! })).filter((e) => !Number.isNaN(e.v)).sort((a, b) => b.v - a.v)[0];
    charts.rivals.value.textContent = lead && at.year >= (rivalRows.years[0] ?? Infinity) - 10 ? `${store.civs.get(lead.id)?.name ?? "?"} ${formatPeople(lead.v)}` : "";
  }

  function windowOfCentury(century: number): number {
    let total = 0;
    for (const stat of stats) if (centuryOf(stat.year) === century) total += stat.wars;
    return total;
  }

  function yearAt(chart: Chart | "strip", clientX: number): number | null {
    const svg = chart === "strip" ? strip : chart.svg;
    const box = svg.getBoundingClientRect();
    if (box.width === 0 || stats.length === 0) return null;
    const px = ((clientX - box.left) / box.width) * Number(svg.getAttribute("width"));
    const source = chart === "strip" ? charts.population : chart;
    const [from, to] = source.years;
    const t = (px - LEFT) / Math.max(1, source.width - RIGHT - LEFT);
    const year = from + t * (to - from);
    return stats[Math.max(0, nearest(stats, year))]?.year ?? null;
  }

  wrap.addEventListener("pointermove", (event) => {
    const svg = (event.target as Element).closest("svg");
    if (!svg) return;
    const chart = svg === strip ? "strip" : list.find((c) => c.svg === svg);
    if (!chart) return;
    const year = yearAt(chart, event.clientX);
    if (year === null || year === cursor) return;
    cursor = year;
    paintCursor();
  });
  wrap.addEventListener("pointerleave", () => {
    if (wrap.contains(document.activeElement) && (document.activeElement as Element).matches("svg")) return;
    cursor = null;
    paintCursor();
  });
  for (const chart of list) {
    chart.svg.addEventListener("keydown", (event) => {
      if (stats.length === 0) return;
      const now = nearest(stats, cursor ?? stats[stats.length - 1]!.year);
      let next = now;
      if (event.key === "ArrowLeft") next = now - 1;
      else if (event.key === "ArrowRight") next = now + 1;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = stats.length - 1;
      else return;
      event.preventDefault();
      cursor = stats[Math.max(0, Math.min(stats.length - 1, next))]!.year;
      paintCursor();
    });
    chart.svg.addEventListener("focus", () => {
      if (cursor === null && stats.length) {
        cursor = stats[stats.length - 1]!.year;
        paintCursor();
      }
    });
    chart.svg.addEventListener("blur", () => {
      cursor = null;
      paintCursor();
    });
  }
  if ("ResizeObserver" in window) new ResizeObserver(() => open && draw()).observe(wrap);

  function show(): void {
    open = true;
    tool.setAttribute("aria-pressed", "true");
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
      tip.hidden = true;
    });
    draw(true);
    body.focus();
  }

  return {
    frame() {
      scanEvents();
      record();
      if (open && performance.now() - lastDraw >= 500) draw();
    },
    key(key) {
      if (key !== "g") return false;
      if (open) world.panels.close();
      else show();
      return true;
    },
  };
}
