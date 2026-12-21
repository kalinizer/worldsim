import type { Changes } from "../contract";
import type { Feature, View, World } from "../feature";
import { dot, make, refill } from "../ui/dom";
import { civColor } from "../ui/text";
import { formatYear } from "../year";
import { compare, END_YEAR, loadWorlds, recap, saveWorld, Tracker, type Award, type Lead, type Recap, type Snapshot, type Target } from "./recap-logic";
import "./recap.css";

const ICON = "M5 3h8v4a4 4 0 0 1-8 0V3zM5 4.5H3v1.5a2.5 2.5 0 0 0 2.5 2.5M13 4.5h2v1.5a2.5 2.5 0 0 1-2.5 2.5M9 11v3M6 15h6";
const TROPHY = "M4 2h8v4a4 4 0 0 1-8 0V2zM4 3.5H2v1a2.5 2.5 0 0 0 2.5 2.5M12 3.5h2v1a2.5 2.5 0 0 1-2.5 2.5M8 10v2.5M5.5 14h5";
const NS = "http://www.w3.org/2000/svg";
/** The recap is worked out again at most this often while it is open. */
const REFRESH_MS = 1500;

function trophy(): SVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "rc-trophy");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", TROPHY);
  svg.append(path);
  return svg;
}

/** The recap of the world: awards, who was on top, the peace rating and the strangest facts. */
export function setUp(world: World): Feature {
  const { store } = world;
  const tracker = new Tracker();
  let open = false;
  let endShown = false;
  let lastYear = Number.NaN;
  let lastDraw = -1e9;
  let before: Snapshot | undefined;
  let current: Recap | null = null;

  const tool = world.addTool("Recap", "r", ICON, () => (open ? world.panels.close() : show()));
  const { panel, heading, body } = world.panels.make("recap-panel", "The world in review");
  const status = make("p", { class: "rc-status", role: "status" });
  body.append(status);
  const content = make("div", { class: "rc-content" });
  body.append(content);

  const act = (target: Target): void => {
    if (!target) return;
    if (target.kind === "civ") world.openCiv(target.id);
    else if (target.kind === "city") world.openCity(target.id);
    else if (target.kind === "person") world.openPerson(target.id);
    else {
      const event = store.event(target.id);
      if (event) world.showEvent(event);
    }
  };

  const section = (title: string, ...kids: (Node | string)[]): HTMLElement => make("section", { class: "rc-section" }, make("h3", { class: "label" }, title), ...kids);

  const awardCard = (award: Award): HTMLElement => {
    const inner = [trophy(), make("span", { class: "rc-card-title" }, award.title), make("strong", { class: "rc-card-head" }, award.headline), make("span", { class: "rc-card-detail" }, award.detail)];
    if (!award.target) return make("li", { class: "rc-card" }, ...inner);
    const button = make("button", { type: "button", class: "rc-card rc-open", "data-key": award.id }, ...inner);
    button.addEventListener("click", () => act(award.target));
    return make("li", {}, button);
  };

  const stripFor = (leads: readonly Lead[]): HTMLElement => {
    const first = leads[0]!.from;
    const span = leads[leads.length - 1]!.to + 10 - first;
    const bar = make("div", { class: "rc-strip", role: "img", "aria-label": `Who led, from ${formatYear(first)} to ${formatYear(leads[leads.length - 1]!.to)}. The list below tells it in words.` });
    const totals = new Map<number, number>();
    for (const run of leads) {
      const length = run.to + 10 - run.from;
      totals.set(run.civ, (totals.get(run.civ) ?? 0) + length);
      const civ = store.civs.get(run.civ);
      const part = make("span", { class: "rc-run", title: `${civ?.name ?? "Unknown"}, ${formatYear(run.from)} to ${formatYear(run.to + 9)}` });
      part.style.flexGrow = String(length / span);
      part.style.setProperty("--color", civColor(civ));
      bar.append(part);
    }
    const most = [...totals].sort(([ia, a], [ib, b]) => b - a || ia - ib).slice(0, 6);
    const legend = make(
      "ul",
      { class: "rc-legend" },
      ...most.map(([id, years]) => make("li", {}, dot(civColor(store.civs.get(id))), make("span", {}, store.civs.get(id)?.name ?? "Unknown"), make("span", { class: "caption" }, `${years.toLocaleString("en-US")} years on top`))),
    );
    return make("div", {}, bar, make("div", { class: "rc-axis caption" }, make("span", {}, formatYear(first)), make("span", {}, formatYear(leads[leads.length - 1]!.to))), legend);
  };

  const copy = make("button", { type: "button", class: "rc-copy" }, "Copy the summary");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(current?.summary.join("\n") ?? "");
      status.textContent = "Summary copied.";
    } catch {
      status.textContent = "The summary could not be copied.";
    }
  });

  function render(): void {
    const now = recap({
      year: store.year,
      worldName: world.info.name,
      seed: world.info.seed,
      civs: store.civs,
      settlements: store.settlements,
      persons: store.persons,
      faiths: store.faiths,
      folks: store.folks,
      sites: store.sites,
      events: store.events,
      stats: store.stats,
      tracker,
    });
    current = now;
    lastDraw = performance.now();
    lastYear = store.year;
    heading.textContent = now.ended ? "The end of the world" : "The world in review";
    status.textContent = now.ended ? `History is told to ${formatYear(END_YEAR)}. This is how it went.` : `So far, up to ${formatYear(store.year)}. It grows as the world runs.`;
    const parts: HTMLElement[] = [];
    parts.push(section("In short", ...now.summary.map((line) => make("p", { class: "rc-line" }, line)), copy));
    if (now.awards.length > 0) parts.push(section("Awards", make("ul", { class: "rc-cards" }, ...now.awards.map(awardCard))));
    if (now.leads.length > 0) {
      const chunk: (Node | string)[] = [stripFor(now.leads)];
      if (now.turning) {
        const turning = now.turning;
        const line = make("button", { type: "button", class: "rc-turn" }, make("strong", {}, "The turning point. "), turning.text);
        line.addEventListener("click", () => act(turning.target));
        chunk.push(line);
      }
      parts.push(section("Who was on top", ...chunk));
    }
    if (now.peace) {
      parts.push(
        section(
          "Peace rating",
          make("div", { class: "rc-peace" }, make("span", { class: "rc-score" }, String(now.peace.rating)), make("span", {}, make("strong", {}, now.peace.word), make("br"), ...now.peace.lines.map((line) => make("span", { class: "rc-peace-line" }, line)))),
        ),
      );
    }
    parts.push(section("Story score", make("div", { class: "rc-peace" }, make("span", { class: "rc-score" }, String(now.story.score)), make("span", {}, make("strong", {}, now.story.word), make("br"), make("span", { class: "rc-peace-line" }, "Turning points, great events, falls, battles and faiths, out of 100.")))));
    if (now.firsts.length > 0) {
      const rows = now.firsts.map((first) => {
        const open = make("button", { type: "button", class: "rc-first" }, make("span", { class: "rc-first-year" }, formatYear(first.year)), first.text);
        open.addEventListener("click", () => act({ kind: "event", id: first.event }));
        return make("li", {}, open);
      });
      parts.push(section("Hall of firsts", make("ol", { class: "rc-firsts" }, ...rows)));
    }
    if (now.shame.length > 0) {
      const rows = now.shame.map((row) => {
        const open = make("button", { type: "button", class: "rc-first" }, make("span", { class: "rc-first-year" }, row.label), row.text);
        open.addEventListener("click", () => act(row.target));
        return make("li", {}, open);
      });
      parts.push(section("Hall of shame", make("ol", { class: "rc-firsts" }, ...rows)));
    }
    if (now.tongues) parts.push(section("Languages", make("p", { class: "rc-line" }, now.tongues)));
    if (now.facts.length > 0) parts.push(section("Five strangest facts", make("ol", { class: "rc-facts" }, ...now.facts.map((fact) => make("li", {}, fact)))));
    const same = compare(now.snapshot, before);
    if (same.length > 0) parts.push(section("Against the last world", ...same.map((line) => make("p", { class: "rc-line" }, line))));
    if (now.leads.length === 0 && !now.awards.some((award) => award.id === "empire")) parts.splice(1, 0, make("p", { class: "rc-line rc-empty" }, "No realm has risen yet. Let the world run, and the awards will come.")); 
    refill(content, ...parts);
  }

  function show(): void {
    open = true;
    tool.setAttribute("aria-pressed", "true");
    before = loadWorlds().find((one) => one.seed !== world.info.seed);
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
    render();
    if (current) saveWorld(current.snapshot);
    body.focus();
  }

  return {
    frame(changes: Changes | null, view: View): void {
      if (changes) tracker.feed(changes, view.lands, () => store.realms()[0]?.id ?? 0);
      if (open && store.year !== lastYear && performance.now() - lastDraw > REFRESH_MS) render();
      // The ending shows itself once, and not while a saved game is loading.
      if (!endShown && !world.god.skipping && store.year >= END_YEAR) {
        endShown = true;
        show();
      }
    },
    key(key: string): boolean {
      if (key !== "r") return false;
      if (open) world.panels.close();
      else show();
      return true;
    },
  };
}
