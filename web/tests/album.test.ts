import { describe, expect, it } from "vitest";
import { ALBUM_PAGES, addPage, albumHtml } from "../src/features/album-logic";

describe("century album (1158)", () => {
  const png = "data:image/png;base64,AAAA";
  it("keeps one page a century in order, up to a limit", () => {
    let pages = addPage([], { year: 200, picture: png, caption: "b" });
    pages = addPage(pages, { year: 100, picture: png, caption: "a" });
    pages = addPage(pages, { year: 200, picture: png, caption: "b again" });
    expect(pages.map((p) => p.caption)).toEqual(["a", "b again"]);
    for (let y = 0; y < 100; y++) pages = addPage(pages, { year: y * 100 + 1000, picture: png, caption: "" });
    expect(pages.length).toBe(ALBUM_PAGES);
  });
  it("writes one page with the pictures inside, escaping captions and refusing other data", () => {
    const html = albumHtml("Ash <world>", [{ year: 1, picture: png, caption: "Year 1: *A* & B" }, { year: 2, picture: "javascript:x", caption: "bad" }]);
    expect(html).toContain("Ash &lt;world&gt;");
    expect(html).toContain(png);
    expect(html).toContain("&amp; B");
    expect(html).not.toContain("javascript:");
  });
});
