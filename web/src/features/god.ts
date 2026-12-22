import { Sprite } from "pixi.js";
import type { ActView, Civ, Ending, GodAct, GodView, SkipGoal } from "../contract";
import type { Feature, World } from "../feature";
import type { SkipEnd } from "../god-link";
import { askToLoad, branchAt, dropSave, fromCode, keepSave, nextId, autosaveDue, logSpeed, speedAt, readSaveFile, readSaves, saveFileName, saveFileText, toCode, type Round, type Save } from "../god-saves";
import { FIRST_LAND_BIOME } from "../map/palette";
import { pixelTexture } from "../map/view";
import { getRequested } from "../settings";
import { dot, make, refill } from "../ui/dom";
import { civColor, formatPeople, plural, STAGES } from "../ui/text";
import { formatYear } from "../year";
import {
  ACCEPT, ANSWER, ASCEND, beginningCode, blockedBy, changeRows, choosable, compareText, fate, fillBelief, godColor, groupsOf, LIVE, milestones,
  paperOf, reportTitle, years, type Beginning,
} from "./god-logic";
import { makePaint, RegionPainter } from "./map-modes-paint";
import "./god.css";

const ICON = "M9 1.5v3M9 13.5v3M1.5 9h3M13.5 9h3M3.7 3.7l2 2M12.3 12.3l2 2M14.3 3.7l-2 2M5.7 12.3l-2 2M9 6.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z";
const REFRESH_MS = 300;
const TABS = ["Acts", "Prayers", "Laws", "People", "Gods", "Past"] as const;
type Tab = (typeof TABS)[number];

/** Be the god of one people: act in a year, skip ahead, and see what became of it. */
export function setUp(world: World): Feature {
  const { god, store, info } = world;
  const places = ["", ...info.regions.map((region) => region.name)];
  const { panel, heading, body } = world.panels.make("god-panel", "Be a god");
  body.classList.add("god");
  const tool = world.addTool("Be a god", "b", ICON, () => (open ? world.panels.close() : show()));
  let open = false;
  let drawnAt = 0;
  let tab: Tab = "Acts";

  // ---- The game on the shelf ----

  let save: Save | null = world.loaded;
  let rounds: Round[] = world.loaded?.rounds ?? [];
  // 0026: the speeds the watcher ran at, saved with the game; a loaded game replays them until the watcher picks one.
  let speeds: [number, number][] = [];
  const replay: readonly [number, number][] = world.loaded?.speeds ?? [];
  let replaying = replay.length > 0;
  let lastSpeed: number = world.speed();
  let replaySet: number | null = null;
  if (world.loaded) keepSave(localStorage, world.loaded);

  let savedYear = world.loaded?.year ?? 0;
  function remember(): void {
    const view = god.frame?.view;
    if (!view || god.acts.length === 0) return;
    save = {
      id: save?.id ?? nextId(readSaves(localStorage)), seed: info.seed, settings: getRequested(), world: info.name, god: view.name, year: view.year,
      acts: [...god.acts], rounds, from: save?.from ?? 0, speeds,
    };
    keepSave(localStorage, save);
  }

  function load(next: Save): void {
    remember();
    askToLoad(sessionStorage, next);
    location.reload();
  }

  // 1170: a save file dropped anywhere on the page loads that game.
  document.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
  });
  document.addEventListener("drop", (event) => {
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    event.preventDefault();
    void file.text().then((text) => {
      const read = readSaveFile(text.slice(0, 200_000));
      if (!read) {
        say("That file is not a saved game from this version.");
        show();
        return;
      }
      load({ ...read, id: nextId(readSaves(localStorage)), world: read.world ?? `Seed ${read.seed}`, god: read.god ?? "A god from a file", rounds: [], from: 0 });
    });
  });

  // ---- Bar at the bottom ----

  const title = make("button", { type: "button", class: "god-title" });
  const favor = make("span", { class: "god-favor", title: "Favor: what you can spend. It grows with every believer." });
  const calls = make("button", { type: "button", class: "god-calls", hidden: true });
  const progress = make("span", { class: "god-progress", role: "status" });
  const skips = make("div", { class: "god-skips", role: "group", "aria-label": "Skip ahead" });
  const skipButtons: HTMLButtonElement[] = [];
  for (const [label, count, goal, hint] of [
    ["10 years", 10, "years", "Skip 10 years"],
    ["50", 50, "years", "Skip 50 years"],
    ["200", 200, "years", "Skip 200 years"],
    ["Until news", 300, "big", "Skip until something big happens to your people, 300 years at most"],
  ] as const) {
    const button = make("button", { type: "button", "aria-label": hint, title: hint }, label);
    button.addEventListener("click", () => skip(count, goal));
    skipButtons.push(button);
    skips.append(button);
  }
  const stop = make("button", { type: "button", class: "god-stop", hidden: true }, "Look down now");
  stop.addEventListener("click", () => god.stop());
  const bar = make(
    "section",
    { id: "god-bar", class: "panel god-bar", "aria-label": "Your god", hidden: true },
    make("div", { class: "god-who" }, title, favor, calls),
    make("div", { class: "god-go" }, make("span", { class: "god-skip-label" }, "Skip"), skips, progress, stop),
  );
  document.body.append(bar);
  title.addEventListener("click", () => show("Acts"));
  calls.addEventListener("click", () => show("Prayers"));

  let goal = 0;
  let from = 0;
  function skip(count: number, why: SkipGoal): void {
    const view = god.frame?.view;
    if (!view || god.skipping) return;
    closeSheet();
    rounds = [...rounds, { year: view.year, acts: god.acts.length, name: store.civs.get(view.civ)?.name ?? "Nobody", people: store.civs.get(view.civ)?.population ?? 0 }];
    remember();
    from = view.year;
    goal = why === "years" ? view.year + count : 0;
    world.setSpeed(0);
    world.showPast(null);
    god.skip(why === "life" ? 90 : count, why);
    drawBar();
  }

  function drawBar(): void {
    const view = god.frame?.view;
    bar.hidden = !view;
    if (!view) return;
    const civ = store.civs.get(view.civ);
    title.replaceChildren(
      dot(civColor(civ)),
      make("span", {}, make("b", {}, view.life ? view.life.name : view.name), make("small", {}, view.life ? "a mortal life" : civ ? `god of ${civ.name}` : "god of nobody")),
    );
    favor.textContent = `${Math.floor(view.favor)} favor`;
    const waiting = view.prayers.length + view.offers.length;
    calls.hidden = waiting === 0 || god.skipping || view.life !== null;
    calls.textContent = plural(waiting, "call");
    skips.hidden = god.skipping;
    stop.hidden = progress.hidden = !god.skipping;
    if (god.skipping) progress.textContent = goal ? `${goal - view.year} years left` : `${view.year - from} years passed`;
    if (view.life && !god.skipping) {
      skips.hidden = true;
      stop.hidden = false;
    }
    stop.textContent = view.life ? (god.skipping ? "Pause this life" : "Live on") : "Look down now";
    stop.onclick = view.life && !god.skipping ? () => skip(90, "life") : null;
  }

  // ---- Panel ----

  function show(next: Tab = tab): void {
    tab = next;
    open = true;
    tool.setAttribute("aria-pressed", "true");
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
    draw();
  }

  /** Draws again shortly, but not while a list is open under the pointer. */
  function soon(): void {
    timer ??= setTimeout(() => {
      timer = undefined;
      if (!open) return;
      if (document.activeElement instanceof HTMLSelectElement && panel.contains(document.activeElement) && world.speed() > 0) return soon();
      draw();
    }, Math.max(0, REFRESH_MS - (performance.now() - drawnAt)));
  }
  let timer: ReturnType<typeof setTimeout> | undefined;

  function draw(): void {
    drawnAt = performance.now();
    const view = god.frame?.view;
    if (!view) return drawBeginning();
    heading.textContent = view.name;
    const tabs = make("div", { class: "god-tabs", role: "tablist" });
    for (const name of TABS) {
      const count = name === "Prayers" ? view.prayers.length + view.offers.length : 0;
      const button = make("button", { type: "button", role: "tab", "data-key": `tab-${name}`, "aria-selected": String(name === tab) }, count ? `${name} ${count}` : name);
      button.addEventListener("click", () => ((tab = name), draw(), body.scrollTo(0, 0)));
      tabs.append(button);
    }
    const content: Record<Tab, (view: GodView) => Node[]> = { Acts: acts, Prayers: prayers, Laws: laws, People: people, Gods: gods, Past: pastTab };
    refill(body, head(view), tabs, ...content[tab](view));
  }

  function head(view: GodView): HTMLElement {
    const meter = (label: string, value: number, hint: string) =>
      make("div", { class: "god-meter", title: hint }, make("span", {}, label), make("i", { style: `--v:${value}%` }), make("b", {}, `${value}%`));
    return make(
      "div",
      { class: "god-head" },
      make("p", { class: "god-sub" }, `God of ${view.domain}. ${view.mood[0]!.toUpperCase()}${view.mood.slice(1)}. ${plural(view.believers, "believer")}.`),
      meter("Faith", view.fervor, "How strongly they believe. Signs and answered prayers raise it."),
      meter("Waiting for miracles", view.spoiled, "Too many gifts, and they stop trying by themselves."),
      view.image > 15 ? meter("A wrong picture of you", view.image, "How far the god they pray to has moved away from you. Explain a law or call an apostle.") : null,
      ...view.words.map((text) => make("p", { class: "god-word" }, text)),
      view.life ? make("p", { class: "god-word" }, `You are ${view.life.name}, born ${formatYear(view.life.born)}. You remember nothing.`) : null,
    );
  }

  // ---- Before the game: choosing ----

  const plan: Beginning & { civ: number } = { civ: 0, domain: 0, gift: 0, flaw: 0, alone: false, hard: false, trial: false };
  let turn = 0;

  function drawBeginning(): void {
    heading.textContent = "Be a god";
    const list = choosable(store.civs);
    if (!list.some((civ) => civ.id === plan.civ)) plan.civ = 0;
    const choose = (civ: Civ) => {
      plan.civ = civ.id;
      const home = homeOf(civ.id);
      if (home) world.jumpTo(home);
      draw();
    };
    const rows = list.slice(0, 60).map((civ) => {
      const folk = store.folks.get(civ.folk);
      const row = make(
        "button",
        { type: "button", class: "god-people", "data-key": `civ-${civ.id}`, "aria-pressed": String(civ.id === plan.civ) },
        dot(civColor(civ)),
        make("b", {}, civ.name),
        make("small", {}, `${STAGES[civ.stage]} · ${formatPeople(civ.population)}${folk ? ` · ${folk.name}` : ""}`),
      );
      row.addEventListener("click", () => choose(civ));
      return row;
    });
    const weakest = make("button", { type: "button", class: "god-chip" }, "The weakest");
    weakest.addEventListener("click", () => list.length && choose(list.at(-1)!));
    const dice = make("button", { type: "button", class: "god-chip" }, "Let fate choose");
    dice.addEventListener("click", () => {
      turn += 1;
      const roll = (count: number, salt: number) => fate(info.seed, store.year, turn * 8 + salt, count);
      Object.assign(plan, { domain: roll(god.setup.domains.length, 1), gift: roll(god.setup.gifts.length, 2), flaw: roll(god.setup.flaws.length, 3) });
      if (list.length) choose(list[roll(list.length, 4)]!);
    });
    const picker = (label: string, key: "domain" | "gift" | "flaw", options: readonly { name: string; note: string }[]) => {
      const select = make("select", { "data-key": key, "aria-label": label }, ...options.map((one, i) => make("option", { value: String(i), selected: plan[key] === i }, one.name)));
      select.addEventListener("change", () => ((plan[key] = Number(select.value)), draw()));
      return make("label", { class: "god-field" }, make("span", {}, label), select, make("small", {}, options[plan[key]]?.note ?? ""));
    };
    const check = (label: string, key: "alone" | "hard" | "trial", note: string) => {
      const box = make("input", { type: "checkbox", checked: plan[key], "data-key": key });
      box.addEventListener("change", () => (plan[key] = box.checked));
      return make("label", { class: "god-check" }, box, make("span", {}, label, make("small", {}, note)));
    };
    const chosen = store.civs.get(plan.civ);
    const begin = make("button", { type: "button", class: "god-do", disabled: !chosen }, chosen ? `Look after ${chosen.name}` : "Choose a people first");
    begin.addEventListener("click", () => void start());
    refill(
      body,
      make("p", { class: "god-lead" }, "Choose one people. Act in a year, skip ahead, and see what became of them. They are free, they misunderstand you, and other gods want things too."),
      ...shelf(),
      make("h3", {}, "Your people"),
      make("div", { class: "god-chips" }, dice, weakest),
      make("div", { class: "god-list" }, ...rows),
      make("h3", {}, "You"),
      picker("God of", "domain", god.setup.domains),
      picker("Their gift", "gift", god.setup.gifts),
      picker("Their flaw", "flaw", god.setup.flaws),
      check("No other gods", "alone", "Quieter, and lonelier."),
      check("Hard", "hard", "Less favor, and the odds stay hidden."),
      check("The great trial", "trial", "In 2,000 years, all gods send their peoples against each other."),
      begin,
    );
  }

  async function start(): Promise<void> {
    save = null;
    rounds = [];
    const outcome = await god.act({ kind: ASCEND, target: plan.civ, choice: beginningCode(plan) });
    if (!outcome.done) return say(outcome.text);
    tab = "Acts";
    said = "They looked up. Nobody knows your name yet.";
    addMode();
  }

  /** Saved games and a field for a code. */
  function shelf(): Node[] {
    const saves = readSaves(localStorage);
    const rows = saves.map((one) => {
      const go = make("button", { type: "button", class: "god-save", "data-key": `save-${one.id}` }, make("b", {}, one.god), make("small", {}, `${one.world} · ${formatYear(one.year)} · ${plural(one.acts.length - 1, "act")}${one.from ? " · another history" : ""}`));
      go.addEventListener("click", () => load(one));
      const drop = make("button", { type: "button", class: "god-drop", "aria-label": `Forget ${one.god} in ${formatYear(one.year)}`, title: "Forget this game" }, "×");
      // Forgetting cannot be undone, so the first press asks and the second forgets.
      const label = drop.getAttribute("aria-label") ?? "";
      drop.addEventListener("click", () => {
        if (drop.classList.contains("armed")) return (dropSave(localStorage, one.id), draw());
        drop.classList.add("armed");
        drop.textContent = "Forget?";
        drop.setAttribute("aria-label", `Press again to forget ${one.god}. This cannot be undone.`);
      });
      drop.addEventListener("blur", () => {
        drop.classList.remove("armed");
        drop.textContent = "×";
        drop.setAttribute("aria-label", label);
      });
      // 1169: a game can be kept as a file on disk.
      const file = make("button", { type: "button", class: "god-drop", "aria-label": `Save ${one.god} as a file`, title: "Save as a file" }, "↓");
      file.addEventListener("click", () => {
        const url = URL.createObjectURL(new Blob([saveFileText(one)], { type: "application/json" }));
        const link = make("a", { href: url, download: saveFileName(one) });
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      return make("div", { class: "god-save-row" }, go, file, one.id === save?.id ? make("span", { class: "god-here" }, "now") : drop);
    });
    const input = make("input", { type: "text", "aria-label": "Game code", placeholder: "Paste a game code", "data-key": "code", spellcheck: "false" });
    const form = make("form", { class: "god-code" }, input, make("button", { type: "submit", class: "god-chip" }, "Load"));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const read = fromCode(input.value);
      if (!read) {
        input.setCustomValidity("This is not a game code from this version.");
        input.reportValidity();
        input.addEventListener("input", () => input.setCustomValidity(""), { once: true });
        return;
      }
      load({ ...read, id: nextId(readSaves(localStorage)), world: `Seed ${read.seed}`, god: "A god from a code", rounds: [], from: 0 });
    });
    return [make("details", { class: "god-shelf", open: shelfOpen }, summary(`Saved games (${saves.length})`), ...rows, form)];
  }
  let shelfOpen = false;
  function summary(text: string): HTMLElement {
    const made = make("summary", {}, text);
    made.addEventListener("click", () => (shelfOpen = !shelfOpen));
    return made;
  }

  // ---- Acts ----

  let chosenAct = -1;
  let choice = 0;
  let target = 0;
  let said = "";
  let quoteFor = "";
  const quoteLine = make("div", { class: "god-quote" });
  const doIt = make("button", { type: "button", class: "god-do" }, "Do it");
  doIt.addEventListener("click", () => void perform({ kind: chosenAct, target, choice }));

  function say(text: string): void {
    said = text;
    if (open) draw();
  }

  async function perform(act: GodAct): Promise<void> {
    if (busy) return;
    busy = true;
    doIt.disabled = true;
    const outcome = await god.act(act).finally(() => (busy = false));
    if (outcome.done) {
      remember();
      if (act.kind === LIVE) return skip(90, "life");
      if (act.kind === chosenAct) chosenAct = -1;
    }
    quoteFor = "";
    say(outcome.text);
    if (open) body.scrollTo({ top: 0 });
  }
  let busy = false;

  function acts(view: GodView): Node[] {
    const out: Node[] = [make("p", { class: "god-said", "aria-live": "polite" }, said || "What do you do? You can also do nothing, and skip ahead.")];
    for (const group of groupsOf(view.acts)) {
      out.push(make("h3", {}, group.name, make("small", {}, group.note)));
      for (const act of group.acts) out.push(actRow(act, view));
    }
    return out;
  }

  function actRow(act: ActView, view: GodView): HTMLElement {
    const stuck = blockedBy(act, view);
    const on = act.kind === chosenAct;
    const row = make(
      "button",
      { type: "button", class: "god-act", "data-key": `act-${act.kind}`, "aria-expanded": String(on) },
      make("b", {}, act.name),
      make("span", { class: "god-cost" }, act.cost ? String(act.cost) : "free"),
      make("small", {}, stuck || act.note),
    );
    row.classList.toggle("stuck", stuck !== "");
    row.addEventListener("click", () => {
      chosenAct = on ? -1 : act.kind;
      choice = act.choices[0]?.id ?? 0;
      target = firstTarget(act, view);
      quoteFor = "";
      draw();
    });
    if (!on) return row;
    const parts: Node[] = [];
    if (act.choices.length > 0) {
      const select = make("select", { "data-key": "choice", "aria-label": act.name }, ...act.choices.map((one) => make("option", { value: String(one.id), selected: one.id === choice }, one.note ? `${one.label} (${one.note})` : one.label)));
      select.addEventListener("change", () => {
        choice = Number(select.value);
        if (act.aim === "item") target = choice;
        ask();
      });
      parts.push(select);
    }
    if (act.aim !== "own" && act.aim !== "item") parts.push(targetPicker(act, view));
    ask();
    return make("div", { class: "god-open" }, row, make("p", { class: "god-note" }, act.note), ...parts, quoteLine, doIt);
  }

  function firstTarget(act: ActView, view: GodView): number {
    switch (act.aim) {
      case "own":
      case "realm":
        return view.civ;
      case "law":
        return view.laws[0]?.id ?? 0;
      case "god":
        return view.gods.find((one) => one.ended === null)?.id ?? 0;
      case "item":
        return act.choices[0]?.id ?? 0;
      case "region":
        return homeOf(view.civ);
      case "foreign":
        return choosable(store.civs).find((civ) => civ.id !== view.civ)?.id ?? 0;
    }
  }

  function targetPicker(act: ActView, view: GodView): HTMLElement {
    const onMap = make("button", { type: "button", class: "god-chip", "data-key": "on-map" }, "Choose on the map");
    onMap.addEventListener("click", () => {
      void world.pickPlace(`${act.name}: click ${act.aim === "region" ? "a place on land" : "a people"}`).then((place) => {
        if (place) target = act.aim === "region" ? place.region : place.civ || target;
        show("Acts");
      });
    });
    if (act.aim === "region") return make("div", { class: "god-target" }, make("span", {}, places[target] || "No place chosen"), onMap);
    const options =
      act.aim === "law" ? view.laws.map((law) => [law.id, law.now] as const)
      : act.aim === "god" ? view.gods.filter((one) => one.ended === null).map((one) => [one.id, `${one.name}, ${one.nature}`] as const)
      : choosable(store.civs).filter((civ) => act.aim === "realm" || civ.id !== view.civ).map((civ) => [civ.id, civ.id === view.civ ? `${civ.name} (yours)` : civ.name] as const);
    const select = make("select", { "data-key": "target", "aria-label": "Whom" }, ...options.map(([id, name]) => make("option", { value: String(id), selected: id === target }, name)));
    select.addEventListener("change", () => ((target = Number(select.value)), ask()));
    return make("div", { class: "god-target" }, select, act.aim === "realm" || act.aim === "foreign" ? onMap : null);
  }

  /** Asks the core for price and odds, and shows them when they come. */
  function ask(): void {
    const key = [chosenAct, target, choice, god.frame?.view.year, god.frame?.view.favor].join();
    if (key === quoteFor) return;
    quoteFor = key;
    doIt.disabled = true;
    void god.quote({ kind: chosenAct, target, choice }).then((quote) => {
      if (key !== quoteFor) return;
      const odds = quote.odds === null ? "The odds are hidden" : `${quote.odds}% chance`;
      doIt.disabled = quote.blocked !== "" || busy;
      quoteLine.replaceChildren(
        make("b", {}, quote.blocked || `${quote.cost ? `${quote.cost} favor` : "Free"} · ${odds}`),
        ...quote.why.map((text) => make("small", {}, text)),
      );
    });
  }

  // ---- Other tabs ----

  function prayers(view: GodView): Node[] {
    const out: Node[] = [make("p", { class: "god-said", "aria-live": "polite" }, said || "Answering costs less than doing the same unasked.")];
    if (view.offers.length > 0) out.push(make("h3", {}, "Waiting for your word"));
    for (const offer of view.offers) {
      const yes = make("button", { type: "button", class: "god-chip", "data-key": `offer-${offer.id}`, disabled: offer.cost > view.favor }, offer.cost ? `Agree · ${Math.ceil(offer.cost)} favor` : "Agree");
      yes.addEventListener("click", () => void perform({ kind: ACCEPT, target: offer.id, choice: 0 }));
      out.push(make("div", { class: "god-prayer" }, make("p", {}, offer.text), make("small", {}, `Until ${formatYear(offer.until)}`), yes));
    }
    out.push(make("h3", {}, "Prayers"));
    if (view.prayers.length === 0) out.push(make("p", { class: "god-none" }, "Nobody asks for anything. Enjoy it."));
    view.prayers.forEach((prayer, index) => {
      const cost = view.prayerCosts[index] ?? 0;
      const yes = make("button", { type: "button", class: "god-chip", "data-key": `prayer-${prayer.id}`, disabled: cost > view.favor }, `Answer · ${cost} favor`);
      yes.addEventListener("click", () => void perform({ kind: ANSWER, target: prayer.id, choice: 0 }));
      const where = make("button", { type: "button", class: "god-link" }, places[prayer.region] ?? "");
      where.addEventListener("click", () => world.jumpTo(prayer.region));
      out.push(make("div", { class: "god-prayer" }, make("p", {}, `“${prayer.text}”`), make("small", {}, `${prayer.who}, `, where, `, ${formatYear(prayer.year)}`), yes));
    });
    return out;
  }

  function laws(view: GodView): Node[] {
    if (view.laws.length === 0) return [make("p", { class: "god-none" }, "You have given them no laws. Find them under Acts. A law works for centuries, and slowly changes its meaning.")];
    return view.laws.map((law) =>
      make(
        "article",
        { class: "god-law" },
        make("h4", {}, law.now),
        law.now === law.first ? null : make("p", { class: "god-first" }, `You said: “${law.first}”`),
        make("small", {}, `Given ${formatYear(law.year)} · kept ${law.kept}% · ${plural(law.keepers.length, "people")}`.replace(/peoples?$/, law.keepers.length === 1 ? "people" : "peoples")),
        law.readings.length > 1 ? make("ol", {}, ...law.readings.map(([year, text]) => make("li", {}, `${formatYear(year)}: ${text}`))) : null,
        law.split !== null ? make("small", {}, `Split a people in ${formatYear(law.split)}`) : null,
      ),
    );
  }

  function people(view: GodView): Node[] {
    const civ = store.civs.get(view.civ);
    const out: Node[] = [];
    if (civ) {
      const more = make("button", { type: "button", class: "god-chip" }, `Open ${civ.name}`);
      more.addEventListener("click", () => world.openCiv(civ.id));
      out.push(make("p", { class: "god-lead" }, `${civ.name}, ${formatPeople(civ.population)} people. Gift: ${view.gift.toLowerCase()}. Flaw: ${view.flaw.toLowerCase()}.`), more);
    }
    out.push(make("h3", {}, "What they are like"));
    for (const [low, high, value] of view.character) {
      out.push(make("div", { class: "god-trait" }, make("span", {}, low), make("i", { style: `--v:${50 + value / 2}%` }), make("span", {}, high)));
    }
    if (view.apostle) out.push(make("h3", {}, "Your apostle"), make("p", {}, `${view.apostle.name}, ${view.manner}, ${view.year - view.apostle.born} years old.`));
    if (view.children.length > 0) {
      out.push(make("h3", {}, "Chosen children"));
      for (const child of [...view.children].reverse()) out.push(make("p", { class: "god-line" }, child.fate || `${child.name}, born ${formatYear(child.born)}. Nothing to see yet.`));
    }
    if (view.relics.length > 0) {
      out.push(make("h3", {}, "Relics"));
      for (const relic of view.relics) {
        out.push(
          make("article", { class: "god-law" }, make("h4", {}, relic.name[0]!.toUpperCase() + relic.name.slice(1)), make("small", {}, `Weight ${Math.round(relic.weight * 100)}% · with ${store.civs.get(relic.civ)?.name ?? "nobody"}`), make("ol", {}, ...relic.past.slice(-5).map(([year, text]) => make("li", {}, `${formatYear(year)}: ${text}`)))),
        );
      }
    }
    if (view.family) {
      out.push(make("h3", {}, `The family ${view.family.house}`));
      for (const one of [...view.family.line].reverse().slice(0, 12)) out.push(make("p", { class: "god-line" }, `${one.name}, ${one.trade}, ${one.place}, born ${formatYear(one.born)}${one.note ? `, ${one.note}` : ""}`));
      if (view.family.line.length > 12) out.push(make("small", {}, `And ${view.family.line.length - 12} before them.`));
    }
    if (view.lives.length > 0) {
      out.push(make("h3", {}, "Lives you lived"));
      for (const [name, trade, born, died] of view.lives) out.push(make("p", { class: "god-line" }, `${name}, ${trade}, ${years(born, died)}`));
    }
    if (view.blessings.length > 0) {
      out.push(make("h3", {}, "At work now"));
      for (const [name, on, until] of view.blessings) out.push(make("p", { class: "god-line" }, `${name} on ${store.civs.get(on)?.name ?? "the land"}, until ${formatYear(until)}`));
    }
    return out;
  }

  function gods(view: GodView): Node[] {
    const belief = make("button", { type: "button", class: "god-chip" }, "Show who believes in whom");
    belief.addEventListener("click", () => document.querySelector<HTMLButtonElement>('#modes [data-mode="gods"]')?.click());
    const out: Node[] = [belief];
    if (view.nextCouncil !== null) out.push(make("p", { class: "god-lead" }, `The gods meet again in ${formatYear(view.nextCouncil)}.`));
    if (view.trial !== null && view.trial > view.year) out.push(make("p", { class: "god-word" }, `The great trial begins in ${formatYear(view.trial)}.`));
    if (view.gods.length === 0) out.push(make("p", { class: "god-none" }, "You are alone up here."));
    for (const other of view.gods) {
      const civ = store.civs.get(other.civ);
      out.push(
        make(
          "article",
          { class: other.ended === null ? "god-other" : "god-other ended" },
          dot(godColor(other.id + 1)),
          make("div", {}, make("h4", {}, `${other.name}, ${other.nature}`), make("p", {}, other.ended === null ? other.note : `Forgotten since ${formatYear(other.ended)}.`), other.ended === null ? make("small", {}, `${civ ? `God of ${civ.name}` : "No people"} · ${formatPeople(other.believers)} believers · ${other.feeling}${other.pact > view.year ? ` · pact until ${formatYear(other.pact)}` : ""}`) : null),
        ),
      );
    }
    return out;
  }

  function pastTab(view: GodView): Node[] {
    const out: Node[] = [];
    if (view.ending) {
      const again = make("button", { type: "button", class: "god-chip" }, "Read the ending again");
      again.addEventListener("click", () => showEnding(view.ending!));
      out.push(again);
    }
    out.push(make("h3", {}, "Go back", make("small", {}, "This history stays on the shelf.")));
    if (rounds.length === 0) out.push(make("p", { class: "god-none" }, "Every skip leaves a moment here that you can go back to."));
    const list = make("div", { class: "god-list small" });
    for (const [index, round] of [...rounds.entries()].reverse()) {
      const go = make("button", { type: "button", class: "god-people", "data-key": `round-${index}` }, make("b", {}, formatYear(round.year)), make("small", {}, `${round.name} · ${formatPeople(round.people)}`));
      go.addEventListener("click", () => {
        remember();
        if (save) load(branchAt(save, index, nextId(readSaves(localStorage))));
      });
      list.append(go);
    }
    if (rounds.length > 0) out.push(list);
    out.push(...shelf());
    if (save) {
      const copy = make("button", { type: "button", class: "god-chip" }, "Copy this game as a code");
      copy.addEventListener("click", () => {
        remember();
        navigator.clipboard.writeText(toCode(save!)).then(() => (copy.textContent = "Copied"), () => (copy.textContent = "Copying is not allowed here"));
      });
      out.push(copy);
    }
    out.push(make("h3", {}, "What you did"));
    for (const deed of [...view.deeds].reverse()) {
      if (!deed.text) continue;
      out.push(make("article", { class: deed.took ? "god-deed" : "god-deed failed" }, make("small", {}, formatYear(deed.year)), make("p", {}, deed.text), ...deed.echoes.filter((echo) => echo.text).slice(-3).map(echoLine)));
    }
    return out;
  }

  function echoLine(echo: { year: number; event: number; text: string }): HTMLElement {
    const line = make("button", { type: "button", class: "god-echo" }, make("small", {}, formatYear(echo.year)), echo.text.replaceAll("*", ""));
    const event = store.event(echo.event);
    if (event) line.addEventListener("click", () => (closeSheet(), world.showEvent(event)));
    else line.disabled = true;
    return line;
  }

  // ---- Report and ending ----

  const sheet = make("section", { id: "god-sheet", class: "god-sheet", role: "dialog", "aria-modal": "false", "aria-labelledby": "god-sheet-title", tabindex: "-1", hidden: true });
  document.body.append(sheet);
  function closeSheet(): void {
    sheet.hidden = true;
  }
  function openSheet(paper: string, ...children: (Node | null)[]): void {
    sheet.className = `god-sheet ${paper}`;
    const close = make("button", { type: "button", class: "close", "aria-label": "Close" }, "×");
    close.addEventListener("click", closeSheet);
    sheet.replaceChildren(close, ...children.filter((child) => child !== null));
    sheet.hidden = false;
    sheet.scrollTo(0, 0);
    sheet.focus({ preventScroll: true });
  }

  let endingShown = world.loaded !== null ? "loaded" : "";

  function showReport({ report, reason }: SkipEnd): void {
    remember();
    drawBar();
    said = "";
    if (open) draw();
    const view = god.frame?.view;
    if (!report || !view || view.life) return;
    const { before, after } = report;
    const rows = changeRows(report).map((row) =>
      make("div", { class: `god-change way${row.way}` }, make("dt", {}, row.label), make("dd", {}, row.before, make("i", { "aria-label": "then" }, " → "), make("b", {}, row.after))),
    );
    const deeds = report.deeds.map((deed) => {
      const ask = make("button", { type: "button", class: "god-link" }, "What if you hadn't?");
      ask.addEventListener("click", () => {
        ask.disabled = true;
        ask.textContent = "Playing the other history…";
        void god.whatIf(deed.nth!).then(({ here, there }) => ask.replaceWith(make("p", { class: "god-without" }, here ? compareText(here, there) : "Nobody can say.")));
      });
      return make(
        "article",
        { class: deed.took ? "god-deed" : "god-deed failed" },
        make("small", {}, `${formatYear(deed.year)} · ${deed.name}${deed.took ? "" : " · did not work"}`),
        make("p", {}, deed.text),
        ...deed.echoes.slice(-4).map(echoLine),
        deed.told ? make("p", { class: "god-told" }, deed.told) : null,
        deed.nth === null ? null : ask,
      );
    });
    const happened = milestones(store.events, report);
    const go = make("button", { type: "button", class: "god-do" }, "Act again");
    go.addEventListener("click", () => (closeSheet(), show("Acts")));
    const ending = view.ending && endingShown !== view.ending.title + view.ending.year ? view.ending : null;
    const end = ending && make("button", { type: "button", class: "god-do" }, "Read the ending");
    end?.addEventListener("click", () => showEnding(ending!));
    openSheet(
      paperOf(after.age),
      make("p", { class: "god-kicker" }, years(before.year, after.year)),
      make("h2", { id: "god-sheet-title" }, reportTitle(report)),
      reason ? make("p", { class: "god-reason" }, reason) : null,
      make("dl", {}, ...rows),
      make("ul", {}, ...report.lines.map((line) => make("li", {}, line))),
      happened.length > 0 ? make("h3", {}, "What happened to them") : null,
      ...happened.map((event) => echoLine({ year: event.year, event: event.id, text: event.text })),
      report.life ? make("h3", {}, "The life you lived") : null,
      ...(report.life ?? []).map(echoLine),
      deeds.length > 0 ? make("h3", {}, "What came of your deeds") : null,
      ...deeds,
      report.others.length > 0 ? make("h3", {}, "What the other gods did") : null,
      ...report.others.map(([year, text]) => make("p", { class: "god-line" }, `${formatYear(year)}: ${text.replaceAll("*", "")}`)),
      make("div", { class: "god-buttons" }, go, end),
    );
  }

  function showEnding(ending: Ending): void {
    endingShown = ending.title + ending.year;
    const on = make("button", { type: "button", class: "god-do" }, "Keep watching over them");
    on.addEventListener("click", closeSheet);
    openSheet(
      "ending",
      make("p", { class: "god-kicker" }, `An ending · ${formatYear(ending.year)}`),
      make("h2", { id: "god-sheet-title" }, ending.title),
      make("p", { class: "god-reason" }, ending.text),
      make("ul", {}, ...ending.lines.map((line) => make("li", {}, line.replaceAll("*", "")))),
      make("div", { class: "god-buttons" }, on),
    );
  }
  god.whenSkipped(showReport);

  // ---- Map of beliefs ----

  let hasMode = false;
  let modeOn = false;
  let painter: RegionPainter | null = null;
  let sprite: Sprite | null = null;
  const paint = makePaint(info.regionCount);
  paint.borders = true;
  const legend = make("section", { class: "panel god-legend", "aria-label": "Who believes in whom", hidden: true });
  document.body.append(legend);

  function addMode(): void {
    if (hasMode) return;
    hasMode = true;
    world.addMode("gods", "Gods");
  }
  world.map.onMode((mode) => {
    modeOn = mode === "gods";
    if (modeOn && !painter) {
      const land = Uint8Array.from(world.cells.biome, (kind) => (kind >= FIRST_LAND_BIOME ? 1 : 0));
      painter = new RegionPainter(info.width, land, world.cells.cellRegion, info.regionCount);
      sprite = new Sprite(pixelTexture(painter.pixels, info.width, info.height, true));
      world.map.layer("land").addChild(sprite);
    }
    if (sprite) sprite.visible = modeOn;
    legend.hidden = !modeOn;
    if (modeOn) paintBeliefs();
  });

  let lands: Parameters<typeof fillBelief>[2] | null = null;
  function paintBeliefs(): void {
    if (!painter || !sprite || !lands) return;
    fillBelief(paint, god.frame, lands);
    if (painter.update(paint) > 0) {
      sprite.texture.source.update();
      world.map.changed();
    }
    const view = god.frame?.view;
    if (!view) return;
    const rows = [{ id: 0, name: `${view.name} (you)`, believers: view.believers }, ...view.gods.filter((one) => one.ended === null)].sort((a, b) => b.believers - a.believers);
    legend.replaceChildren(make("h3", { class: "label" }, "Believers"), ...rows.map((one) => make("p", {}, dot(godColor(one.id + 1)), make("span", {}, one.name), make("b", {}, formatPeople(one.believers)))));
  }

  function homeOf(id: number): number {
    const civ = store.civs.get(id);
    const capital = civ && store.settlements.get(civ.capital);
    if (capital && capital.endedYear === null) return capital.region;
    for (const town of store.standing.values()) if (town.civ === id) return town.region;
    return 0;
  }

  return {
    frame(_changes, now) {
      lands = now.lands;
      if (now.live) {
        if (replaying) {
          const want = speedAt(replay, store.year);
          if (replaySet !== null && world.speed() !== replaySet && world.speed() !== 0) replaying = false;
          else if (want !== null && want !== world.speed() && world.speed() !== 0) {
            world.setSpeed(want as Parameters<typeof world.setSpeed>[0]);
            replaySet = want;
          } else if (want !== null) replaySet = want;
        }
        if (world.speed() !== lastSpeed) {
          lastSpeed = world.speed();
          speeds = logSpeed(speeds, store.year, lastSpeed);
        }
      }
      // 1159: keep the game saved as the years pass, not only when the player acts.
      if (now.live && god.acts.length > 0 && autosaveDue(savedYear, store.year)) {
        savedYear = store.year;
        remember();
      }
      if (god.frame) addMode();
      drawBar();
      if (open) soon();
    },
    draw() {
      if (modeOn) paintBeliefs();
    },
    key(key) {
      if (key === "b") {
        if (open) world.panels.close();
        else show();
        return true;
      }
      return false;
    },
  };
}

