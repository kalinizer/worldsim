/** 1158: one picture of the map at the turn of each century, kept while watching. */
export interface AlbumPage {
  year: number;
  /** A data: URL of the PNG. */
  picture: string;
  caption: string;
}

/** Pages kept at most; the oldest go first. */
export const ALBUM_PAGES = 60;

export function addPage(pages: readonly AlbumPage[], page: AlbumPage): AlbumPage[] {
  return [...pages.filter((p) => p.year !== page.year), page].sort((a, b) => a.year - b.year).slice(-ALBUM_PAGES);
}

const html = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The album as one web page with the pictures inside it, so it opens anywhere without a server. */
export function albumHtml(title: string, pages: readonly AlbumPage[]): string {
  const body = pages
    .filter((p) => p.picture.startsWith("data:image/png;base64,"))
    .map((p) => `<figure><img src="${p.picture}" alt="${html(p.caption)}"><figcaption>${html(p.caption)}</figcaption></figure>`)
    .join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${html(title)}</title>
<style>body{background:#11100e;color:#f3eee4;font:16px Georgia,serif;max-width:1000px;margin:auto;padding:24px}img{width:100%;image-rendering:pixelated}figure{margin:0 0 32px}figcaption{color:#b3ac9f;margin-top:6px}</style>
</head><body><h1>${html(title)}</h1>
${body}
</body></html>
`;
}
