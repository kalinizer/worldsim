import type { FaithGene, Gene } from "./styles";

type Choices<K extends string> = Readonly<Partial<Record<K, readonly number[]>>>;

/** What builders of a culture choose from. A choice listed twice is twice as likely.
 * Where a tradition says nothing, anything goes. The numbers are explained in kit.ts. */
export interface Tradition {
  /** Shown in the panel of a realm. */
  readonly name: string;
  readonly style: Choices<Gene>;
  readonly faith: Choices<FaithGene>;
}

/** One for each culture of the core, in the order of `TABLE` in core/src/names.rs. */
export const TRADITIONS: readonly Tradition[] = [
  {
    name: "Birch and onion domes",
    style: { roof: [1, 0, 2, 10, 15], cover: [0, 1, 6, 7], plan: [0, 5, 2, 3], wall: [10, 10, 8, 15], trim: [1, 5, 3, 7], base: [0, 1], top: [4, 1, 2, 4], guard: [1, 1, 0], keep: [0, 1, 5], camp: [0, 3], layout: [0, 2] },
    faith: { form: [6, 6, 4], wall: [0, 5, 3], crown: [1, 5, 2], cover: [0, 1] },
  },
  {
    name: "Columns and red tiles",
    style: { roof: [0, 8, 8, 3, 14], cover: [4, 4, 0, 2], plan: [0, 5, 6, 2], wall: [8, 14, 13, 11], trim: [0, 2, 10, 3], base: [0, 1, 3], top: [0, 2, 3], guard: [0, 2], keep: [0, 4, 5], layout: [1, 3, 2] },
    faith: { form: [0, 0, 10, 4], wall: [0, 4, 2], cover: [2, 0, 2] },
  },
  {
    name: "Blue domes and wind towers",
    style: { roof: [11, 14, 21, 21, 3], cover: [0, 1, 3, 0], plan: [6, 0, 4, 6], wall: [13, 9, 12, 13], trim: [3, 10, 4, 10], base: [0, 1], top: [3, 6, 0], guard: [2, 0], keep: [9, 9, 4], tower: [3, 7, 2], camp: [2, 0], layout: [3, 1, 4] },
    faith: { form: [5, 5, 7, 3], wall: [2, 0, 3], cover: [0, 1], crown: [3, 5, 0] },
  },
  {
    name: "Long halls and dragon gables",
    style: { roof: [22, 22, 0, 1, 5], cover: [8, 8, 5, 6, 0], plan: [0, 5, 0, 2], wall: [10, 10, 15], trim: [5, 1, 7, 3], base: [0, 1], top: [1, 2, 0], guard: [1, 4, 0], keep: [5, 1, 4], camp: [4, 3], layout: [2, 0] },
    faith: { form: [9, 4, 8], wall: [5, 5, 1], crown: [4, 1, 0], cover: [1, 0] },
  },
  {
    name: "Round houses and standing stones",
    style: { roof: [1, 10, 1, 0], cover: [6, 7, 8, 0], plan: [1, 1, 1, 0], wall: [11, 15, 9, 10], trim: [0, 2, 6, 3], base: [0, 0, 1], top: [1, 0, 7], guard: [4, 1, 0], keep: [1, 5, 0], camp: [1], layout: [4, 0] },
    faith: { form: [8, 8, 4], wall: [1, 4, 5], crown: [3, 0, 1] },
  },
  {
    name: "Sweeping roofs on posts",
    style: { roof: [5, 5, 4, 10], cover: [6, 7, 0, 6], plan: [5, 0, 5], wall: [10, 13, 10], trim: [1, 3, 7, 11], base: [2, 1, 2, 3], top: [7, 2, 5], guard: [1, 4, 1], keep: [5, 3], tower: [7, 6, 2], camp: [3, 5], layout: [0, 2, 4] },
    faith: { form: [9, 9, 1], wall: [5, 2, 1], crown: [4, 0, 1], cover: [0, 2] },
  },
  {
    name: "Upturned eaves and red columns",
    style: { roof: [16, 16, 16, 4, 9], cover: [0, 0, 5, 3, 1], plan: [6, 0, 5, 6], wall: [8, 8, 12, 15], trim: [8, 8, 1, 3], base: [1, 3, 1], top: [5, 5, 2], guard: [0, 3, 2], keep: [6, 6, 2], tower: [8, 8, 1], camp: [1, 3], layout: [1, 1, 3] },
    faith: { form: [2, 14, 2, 14], wall: [0, 3, 1], crown: [2, 0, 1], cover: [0, 1, 0] },
  },
  {
    name: "Dark tiles and white paper",
    style: { roof: [17, 17, 17, 4, 8], cover: [5, 3, 6, 5], plan: [5, 0, 3, 2], wall: [8, 8, 10], trim: [1, 5, 6, 1], base: [2, 1, 1], top: [5, 5, 2], guard: [3, 0, 3], keep: [2, 2, 6], tower: [8, 0, 1], camp: [3, 5], layout: [1, 2] },
    faith: { form: [11, 2, 11, 2], wall: [0, 5, 1], crown: [0, 2, 4], cover: [2, 1, 0] },
  },
  {
    name: "Carved stone and roof pavilions",
    style: { roof: [20, 20, 11, 15, 14], cover: [0, 1, 4, 0], plan: [6, 5, 0, 7], wall: [14, 12, 13, 8], trim: [10, 10, 3, 4], base: [3, 1, 3], top: [9, 9, 4], guard: [0, 2, 0], keep: [9, 9, 0], tower: [6, 2, 8], camp: [1, 4], layout: [3, 1, 0] },
    faith: { form: [12, 12, 12, 3], wall: [2, 3, 4, 1], crown: [5, 2, 1], cover: [0, 2, 1] },
  },
  {
    name: "Arches around shady courts",
    style: { roof: [11, 11, 14, 21, 13], cover: [0, 6, 0, 9], plan: [6, 6, 4, 0], wall: [8, 13, 9, 14], trim: [10, 10, 3, 4], base: [0, 1], top: [3, 6, 0], guard: [0, 2], keep: [9, 0, 1], tower: [7, 3, 4], camp: [0, 4], layout: [3, 3, 0] },
    faith: { form: [5, 5, 5, 7], wall: [0, 4, 2], crown: [3, 1, 0], cover: [0, 1] },
  },
  {
    name: "Mud towers and toron beams",
    style: { roof: [19, 19, 19, 1, 10], cover: [6, 4, 6, 7], plan: [0, 6, 1, 4], wall: [9, 9, 13], trim: [9, 9, 11, 3], base: [0, 0, 1], top: [8, 8, 0], guard: [2, 2, 1], keep: [7], tower: [3, 6, 1], camp: [1, 4], layout: [0, 4, 3] },
    faith: { form: [13, 13, 13, 8], wall: [2, 3, 2], crown: [2, 0, 1], cover: [2, 0] },
  },
  {
    name: "Round walls and painted bands",
    style: { roof: [1, 10, 1, 1], cover: [6, 7, 6], plan: [1, 1, 1, 0], wall: [9, 11, 13, 11], trim: [11, 11, 6, 3], base: [0, 0, 1], top: [1, 0, 8], guard: [0, 2, 4], keep: [10], tower: [2, 4, 2], camp: [1], layout: [4, 4, 0] },
    faith: { form: [8, 13, 8], wall: [1, 2, 4], crown: [4, 0, 3], cover: [2, 0] },
  },
  {
    name: "Steps and stone crests",
    style: { roof: [10, 10, 1, 11], cover: [6, 6, 7, 4], plan: [0, 1, 6, 0], wall: [14, 8, 13, 11], trim: [3, 11, 4, 11], base: [3, 3, 1], top: [6, 0, 6], guard: [0, 2, 1], keep: [8, 8, 3], tower: [1, 6, 1], camp: [1, 5], layout: [3, 0] },
    faith: { form: [1], wall: [1, 4, 2, 0], crown: [3, 0, 2], cover: [0, 2] },
  },
  {
    name: "Fitted stone on terraces",
    style: { roof: [1, 10, 0, 12], cover: [6, 7, 4, 6], plan: [0, 6, 4], wall: [11, 11, 9, 15], trim: [11, 6, 2, 3], base: [3, 1, 3], top: [6, 0, 6], guard: [0, 2, 0], keep: [3, 3, 8], tower: [6, 1, 0], camp: [1, 5], layout: [1, 3] },
    faith: { form: [1, 7, 1], wall: [1, 4, 1], crown: [3, 3, 4], cover: [0, 2] },
  },
  {
    name: "Stacked gables on stilts",
    style: { roof: [18, 18, 18, 5, 9], cover: [0, 1, 4, 0], plan: [0, 5, 3], wall: [10, 8, 10, 12], trim: [7, 8, 3], base: [2, 2, 2, 1], top: [7, 5, 9], guard: [1, 0, 4], keep: [2, 6], tower: [8, 3, 7], camp: [5, 3], layout: [0, 2, 1] },
    faith: { form: [15, 3, 15, 2], wall: [1, 2, 0], crown: [1, 5, 1], cover: [0, 2] },
  },
  {
    name: "White felt and wide skies",
    style: { roof: [14, 14, 14, 4], cover: [9, 9, 0], plan: [1, 1, 1, 0], wall: [8, 8, 10], trim: [3], base: [0], top: [1, 5, 3], guard: [1, 4], keep: [11, 11, 6], tower: [2, 2, 0], camp: [2], layout: [4, 2, 0] },
    faith: { form: [3, 14, 2], wall: [0, 0, 1], crown: [2, 3, 1], cover: [0, 1] },
  },
  {
    name: "Pylons and painted columns",
    style: { roof: [11, 11, 13, 21], cover: [6, 0, 9], plan: [6, 4, 0, 6], wall: [13, 9, 14, 13], trim: [3, 11, 6, 4], base: [1, 0, 1], top: [6, 0], guard: [2, 0, 2], keep: [12], tower: [3, 3, 0], camp: [0, 4], layout: [1, 3] },
    faith: { form: [7, 7, 1, 0], wall: [2, 2, 1], crown: [3, 0, 2], cover: [0, 2] },
  },
  {
    name: "Pueblos, lodges and mounds",
    style: { roof: [13, 13, 13, 3, 1], cover: [6, 7, 6], plan: [4, 0, 4, 1], wall: [9, 13, 9, 10], trim: [9, 0, 11, 9], base: [0], top: [6, 0], guard: [1, 2, 4], keep: [13, 13, 5], tower: [6, 1, 6], camp: [0, 0, 3], layout: [3, 0, 4] },
    faith: { form: [8, 9, 1, 8], wall: [2, 5, 1], crown: [4, 3, 0], cover: [2, 0] },
  },
];

export const CULTURES = TRADITIONS.length;
