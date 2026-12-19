import { describe, expect, it } from "vitest";
import type { Civ, HistoryEvent } from "../src/contract";
import { chronicleFileName, chronicleHtml, chronicleMarkdown, type BookSource } from "../src/features/chronicle-markdown";

const civ = (id: number, over: Partial<Civ> = {}): Civ => ({
  id, name: `Civ${id}`, stage: 2, age: 1, color: 1, emblem: 0, capital: id * 10, population: 1000,
  foundedYear: 0, endedYear: null, government: 0, flag: 0, ruler: 0, faith: 0, folk: 0, path: 0,
  overlord: 0, wealth: 1, golden: false, ...over,
});

const event = (id: number, over: Partial<HistoryEvent> = {}): HistoryEvent => ({
  id, year: 100, type: 1, civs: [1], region: 1, major: false, epoch: false, importance: 20, text: `Event ${id}.`, ...over,
});

const source = (events: HistoryEvent[], over: Partial<BookSource> = {}): BookSource => ({
  info: { name: "Test World", seed: 42 },
  store: { year: 1200, events, civs: new Map([[1, civ(1)]]) },
  ...over,
});

describe("the chronicle as a Markdown book", () => {
  it("writes a title, metadata, century chapters and every entry oldest first", () => {
    const text = chronicleMarkdown(
      source([
        event(2, { year: 1200, type: 9, text: "A law in *Nakhoralay* forbade the hiring of children." }),
        event(1, { year: -2999, type: 1, text: "The clans around *Simathaya* swore loyalty." }),
      ]),
    );
    expect(text).toContain("# Test World: A Chronicle");
    expect(text).toContain("_Seed 42 · 3,000 BCE to 1,200 CE · 2 entries_");
    expect(text.indexOf("## 30th century BCE")).toBeGreaterThan(-1);
    expect(text.indexOf("## 12th century CE")).toBeGreaterThan(text.indexOf("## 30th century BCE"));
    expect(text).toContain("**3,000 BCE** · Founding — The clans around Simathaya swore loyalty.");
    expect(text).toContain("**1,200 CE** · Politics — A law in Nakhoralay forbade the hiring of children.");
    expect(text.indexOf("swore loyalty")).toBeLessThan(text.indexOf("forbade the hiring"));
    expect(text.endsWith("_Here ends the chronicle._\n")).toBe(true);
  });

  it("handles an empty chronicle and uses the current year", () => {
    const text = chronicleMarkdown(source([], { info: { name: "", seed: 7 }, store: { year: -20, events: [], civs: new Map() } }));
    expect(text).toContain("# A World: A Chronicle");
    expect(text).toContain("_Seed 7 · Up to 21 BCE · 0 entries_");
    expect(text).toContain("Nothing was written down.");
    expect(text).not.toContain("## ");
  });

  it("marks turning points, shows why lines and names unknown types", () => {
    const text = chronicleMarkdown(
      source([event(1, { year: 0, type: 99, epoch: true, text: "Something happened.", why: "a lost war" })]),
    );
    expect(text).toContain("**1 BCE** · Event · Turning point — Something happened.");
    expect(text).toContain("_Why: a lost war_");
    expect(text).toContain("## 1st century BCE");
  });

  it("sorts entries by year then id and groups one century together", () => {
    const text = chronicleMarkdown(
      source([
        event(3, { year: 105, text: "Later in the century." }),
        event(2, { year: 101, text: "Second." }),
        event(1, { year: 101, text: "First at the same year." }),
      ]),
    );
    expect(text.match(/^## /gm)).toHaveLength(1);
    const order = ["First at the same year.", "Second.", "Later in the century."].map((word) => text.indexOf(word));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("escapes Markdown so event text can never inject markup or links", () => {
    const nasty = "*Evil* <script>alert(1)</script> [click](https://x) # heading\nsecond line ~~strike~~ _under_ `code`";
    const text = chronicleMarkdown(source([event(1, { text: nasty })]));
    expect(text).not.toContain("<script>");
    expect(text).not.toContain("*Evil*");
    expect(text).not.toContain("[click](https://x)");
    expect(text).not.toContain("~~strike~~");
    expect(text).not.toContain("`code`");
    expect(text).not.toContain("\nsecond line");
    expect(text).toContain("second line");
    expect(text).toContain("&lt;script&gt;");
    expect(text).toContain("\\[click\\](https://x)");
    expect(text).toContain("\\# heading second line");
  });
});

describe("the chronicle as an HTML book", () => {
  it("writes one complete escaping page with chapters and entries", () => {
    const html = chronicleHtml(
      source([
        event(1, { year: 100, type: 0, major: true, text: "*Aster* and *Brine* fought." }),
        event(2, { year: 120, type: 3, epoch: true, text: "A discovery <in> & \"the\" 'open'.", why: "<b>new</b> tools" }),
      ]),
    );
    expect(html.startsWith("<!doctype html>\n")).toBe(true);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain("<title>Test World: A Chronicle</title>");
    expect(html).toContain("<h1>Test World</h1>");
    expect(html).toContain("Seed 42 · 100 CE to 1,200 CE · 2 entries");
    expect(html).toContain("2nd century CE");
    expect(html).toContain("2 entries");
    expect(html).toContain('class="event major" id="event-1"');
    expect(html).toContain('class="event epoch" id="event-2"');
    expect(html).toContain('<span class="tag">Turning point</span>');
    expect(html).toContain("Aster and Brine fought.");
    expect(html).toContain("A discovery &lt;in&gt; &amp; &quot;the&quot; &#39;open&#39;.");
    expect(html).toContain('<p class="why">Why: &lt;b&gt;new&lt;/b&gt; tools</p>');
    expect(html).not.toContain("<b>new</b>");
    expect(html).not.toContain("<in>");
    expect(html).not.toContain("<script");
    expect(html).toContain("<footer>Here ends the chronicle.</footer>");
    expect(html.endsWith("</html>\n")).toBe(true);
  });

  it("handles an empty chronicle", () => {
    const html = chronicleHtml(source([], { info: { name: "Ice & Fire", seed: 9 }, store: { year: 1, events: [], civs: new Map() } }));
    expect(html).toContain("<title>Ice &amp; Fire: A Chronicle</title>");
    expect(html).toContain("Seed 9 · Up to 1 CE · 0 entries");
    expect(html).toContain('<p class="empty">Nothing was written down.</p>');
    expect(html).not.toContain('<ol class="events">');
  });

  it("gives safe negative and positive century anchors", () => {
    const html = chronicleHtml(source([event(1, { year: -50 }), event(2, { year: 50 })]));
    expect(html).toContain('id="century-bce-1"');
    expect(html).toContain('id="century-ce-1"');
  });
});

describe("the chronicle file name", () => {
  it("turns the world name into a safe slug with the seed and format", () => {
    expect(chronicleFileName({ info: { name: "Ice & Fire: Part 2", seed: 42 } }, "markdown")).toBe("ice-fire-part-2-42-chronicle.md");
    expect(chronicleFileName({ info: { name: "  ", seed: 7 } }, "html")).toBe("world-7-chronicle.html");
    expect(chronicleFileName({ info: { name: "Ægir's Isles", seed: 1 } }, "md")).toMatch(/^[a-z0-9-]+-1-chronicle\.md$/);
  });
});
