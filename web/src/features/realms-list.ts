import type { Feature, World } from "../feature";
import { dot, make, refill } from "../ui/dom";
import { AGES, civColor, formatPeople } from "../ui/text";
import { formatYear } from "../year";
import { FIRST_SORT, listRealms, pressColumn, type Sort, type SortKey } from "./realms-list-logic";
import "./realms-list.css";

const ICON = "M3 4h12M3 9h12M3 14h12M3 4h0M3 9h0M3 14h0";
/** The list is drawn again at most this often while it is open. */
const REFRESH_MS = 1000;
/** More than this many rows would make the panel slow to draw. */
const MOST_ROWS = 200;

const COLUMNS: readonly [SortKey, string][] = [
  ["name", "Realm"],
  ["people", "People"],
  ["age", "Age"],
  ["founded", "Founded"],
  ["wealth", "Wealth"],
];

/** Every realm in one list that sorts by any column, living ones only unless asked. */
export function setUp(world: World): Feature {
  const { store } = world;
  let open = false;
  let sort: Sort = FIRST_SORT;
  let fallen = false;
  let lastDraw = -1e9;
  let lastYear = Number.NaN;

  const tool = world.addTool("Realms", "l", ICON, () => (open ? world.panels.close() : show()));
  const { panel, body } = world.panels.make("realms-panel", "Realms");
  const toggle = make("input", { type: "checkbox", id: "realms-fallen" }) as HTMLInputElement;
  toggle.addEventListener("change", () => {
    fallen = toggle.checked;
    render();
  });
  const count = make("p", { class: "rl-count", role: "status" });
  const table = make("table", { class: "rl-table" });
  body.append(make("label", { class: "rl-filter", for: "realms-fallen" }, toggle, " Show fallen realms too"), count, table);

  function render(): void {
    lastDraw = performance.now();
    lastYear = store.year;
    const all = listRealms(store.civs.values(), sort, fallen);
    const rows = all.slice(0, MOST_ROWS);
    count.textContent = all.length === 0 ? "No realm has risen yet." : all.length > rows.length ? `${all.length} realms, the first ${rows.length} shown` : `${all.length} ${all.length === 1 ? "realm" : "realms"}`;
    const head = make(
      "tr",
      {},
      ...COLUMNS.map(([key, label]) => {
        const button = make("button", { type: "button", class: "rl-sort", "data-key": key }, label);
        button.addEventListener("click", () => {
          sort = pressColumn(sort, key);
          render();
        });
        const order = sort.key !== key ? "none" : sort.down ? "descending" : "ascending";
        return make("th", { scope: "col", "aria-sort": order }, button);
      }),
    );
    const lines = rows.map((civ) => {
      const name = make("button", { type: "button", class: "rl-open", "data-key": `civ${civ.id}` }, dot(civColor(civ)), civ.name);
      name.addEventListener("click", () => world.openCiv(civ.id));
      return make(
        "tr",
        { class: civ.endedYear === null ? "" : "rl-fallen" },
        make("td", {}, name),
        make("td", {}, formatPeople(civ.population)),
        make("td", {}, AGES[civ.age] ?? ""),
        make("td", {}, formatYear(civ.foundedYear)),
        make("td", {}, String(Math.round(civ.wealth))),
      );
    });
    refill(table, make("thead", {}, head), make("tbody", {}, ...lines));
  }

  function show(): void {
    open = true;
    tool.setAttribute("aria-pressed", "true");
    world.panels.open(panel, () => {
      open = false;
      tool.setAttribute("aria-pressed", "false");
    });
    render();
    body.focus();
  }

  return {
    frame(): void {
      if (open && store.year !== lastYear && performance.now() - lastDraw > REFRESH_MS) render();
    },
    key(key: string): boolean {
      if (key !== "l") return false;
      if (open) world.panels.close();
      else show();
      return true;
    },
  };
}
