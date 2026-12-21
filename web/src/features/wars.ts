import type { Battle } from "../contract";
import type { Feature, World } from "../feature";
import { dot, make, refill } from "../ui/dom";
import { civColor, eventText, formatPeople, plural } from "../ui/text";
import { formatYear } from "../year";
import { warPages, warVerdict, type WarPage } from "./wars-logic";

const ICON = "M3 15L13 5M13 5h-3M13 5v3M15 15L5 5M5 5h3M5 5v3";
/** Wars listed at most, newest first. */
const MOST = 60;

/** 0848: a page for each war: the two sides, the years, every fight with its dead, and who won more of them. */
export function setUp(world: World): Feature {
  const { store } = world;
  const { panel, body, heading } = world.panels.make("wars-panel", "Wars");
  const tool = world.addTool("Wars", "c", ICON, () => (open ? world.panels.close() : show()));
  const battles: Battle[] = [];
  let open = false;
  let picked: string | null = null;
  let drawn = -1;

  const name = (civ: number) => store.civs.get(civ)?.name ?? "a forgotten realm";
  const side = (civ: number) => make("span", { class: "war-side" }, dot(civColor(store.civs.get(civ))), name(civ));

  function show(): void {
    open = true;
    tool.setAttribute("aria-pressed", "true");
    drawn = -1;
    render();
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
  }

  function row(war: WarPage): HTMLElement {
    const button = make(
      "button",
      { type: "button", class: "war-row", "aria-expanded": String(picked === war.key) },
      make("span", { class: "war-sides" }, side(war.a), make("span", { class: "caption" }, " against "), side(war.b)),
      make("small", { class: "caption" }, `${formatYear(war.from)}${war.to > war.from ? ` to ${formatYear(war.to)}` : ""} · ${plural(war.battles.length, "fight")} · ${formatPeople(war.fallen)} dead`),
    );
    button.addEventListener("click", () => {
      picked = picked === war.key ? null : war.key;
      drawn = -1;
      render();
    });
    const item = make("li", {}, button);
    if (picked === war.key) item.append(page(war));
    return item;
  }

  function page(war: WarPage): HTMLElement {
    const fights = war.battles
      .slice()
      .reverse()
      .slice(0, 30)
      .map((b) => {
        const label = b.name || `A fight in ${world.info.regions[b.region - 1]?.name ?? "the borderlands"}`;
        const jump = make("button", { type: "button", class: "link" }, `${formatYear(b.year)} ${label}`);
        jump.addEventListener("click", () => {
          const event = b.event ? store.event(b.event) : undefined;
          if (event) world.showEvent(event);
          else world.jumpTo(b.region);
        });
        return make("li", {}, jump, make("small", { class: "caption" }, ` ${name(b.winner)} won, ${formatPeople(b.fallen)} dead`));
      });
    const decisive = war.decisive ? make("p", { class: "caption" }, "Decisive: ", eventText(`${war.decisive.name}, ${formatYear(war.decisive.year)}`)) : null;
    return make("div", { class: "war-page" }, make("p", {}, warVerdict(war, name)), ...(decisive ? [decisive] : []), make("ol", { class: "war-fights" }, ...fights));
  }

  function render(): void {
    if (!open || drawn === battles.length) return;
    drawn = battles.length;
    heading.textContent = "Wars";
    const wars = warPages(battles).slice(0, MOST);
    if (wars.length === 0) {
      refill(body, make("p", { class: "caption" }, "No fights yet. Wars show here once realms meet in battle."));
      return;
    }
    refill(body, make("p", { class: "caption" }, "Fights between the same two realms with no fifteen-year pause count as one war."), make("ul", { class: "war-list" }, ...wars.map(row)));
  }

  return {
    frame(changes) {
      if (changes?.battles.length) battles.push(...changes.battles);
      render();
    },
    key(key) {
      if (key !== "c") return false;
      if (open) world.panels.close();
      else show();
      return true;
    },
  };
}
