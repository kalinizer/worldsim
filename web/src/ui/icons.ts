const SVG = "http://www.w3.org/2000/svg";

/** One icon per event type code: crossed swords, flag, rings, star, falling line. */
const EVENT_ICONS = [
  "M3 3l10 10M13 3L3 13M3 10l3 3M13 10l-3 3",
  "M4 14V2.5h9l-2.2 3L13 8.5H4",
  "M6 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  "M8 1.5l1.7 4.8L14.5 8l-4.8 1.7L8 14.5l-1.7-4.8L1.5 8l4.8-1.7z",
  "M2 4l4 4 2.5-2.5L14 11M14 7v4h-4",
] as const;

const PIN = "M8 14.5S3 10 3 6.5a5 5 0 0 1 10 0C13 10 8 14.5 8 14.5zM8 8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z";

/** Emblems by code: sun, chevron, crescent, peak. */
const EMBLEMS = [
  "M20 13a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM19 6h2v4h-2zM19 28h2v4h-2zM7 18h4v2H7zM29 18h4v2h-4zM10.3 10.7l1.4-1.4 2.8 2.8-1.4 1.4zM25.5 25.9l1.4-1.4 2.8 2.8-1.4 1.4zM28.3 9.3l1.4 1.4-2.8 2.8-1.4-1.4zM13.1 24.5l1.4 1.4-2.8 2.8-1.4-1.4z",
  "M9 19l11-9 11 9v6l-11-9-11 9z",
  "M24 8a11.5 11.5 0 1 0 0 22 9.5 9.5 0 1 1 0-22z",
  "M7 28l9-15 4.5 7 3-4.5L33 28z",
] as const;

function svg(viewBox: string, className: string, path: string): SVGSVGElement {
  const made = document.createElementNS(SVG, "svg");
  made.setAttribute("viewBox", viewBox);
  made.setAttribute("aria-hidden", "true");
  made.setAttribute("class", className);
  const line = document.createElementNS(SVG, "path");
  line.setAttribute("d", path);
  made.append(line);
  return made;
}

export function eventIcon(type: number): SVGSVGElement {
  return svg("0 0 16 16", `event-icon type-${type}`, EVENT_ICONS[type] ?? EVENT_ICONS[4]);
}

export function pinIcon(): SVGSVGElement {
  return svg("0 0 16 16", "pin", PIN);
}

/** A swallow-tailed banner in the civ's color with its emblem. */
export function banner(color: string, emblem: number): SVGSVGElement {
  const made = svg("0 0 40 50", "banner", "M0 0h40v50l-20-10L0 50z");
  made.style.setProperty("--color", color);
  const sign = document.createElementNS(SVG, "path");
  sign.setAttribute("d", EMBLEMS[emblem] ?? EMBLEMS[0]);
  sign.setAttribute("class", "emblem");
  made.append(sign);
  return made;
}

/** A filled line chart. Values are spread evenly from left to right. */
export function sparkline(values: readonly number[], label: string): SVGSVGElement {
  const [width, height] = [392, 48];
  const most = Math.max(1, ...values);
  const points = values.map((value, index) => {
    const x = values.length > 1 ? (index / (values.length - 1)) * width : width;
    return `${x.toFixed(1)} ${(height - 2 - (value / most) * (height - 6)).toFixed(1)}`;
  });
  const line = `M${points.join("L")}`;
  const made = svg(`0 0 ${width} ${height}`, "sparkline", `${line}L${width} ${height}L0 ${height}z`);
  made.setAttribute("preserveAspectRatio", "none");
  made.setAttribute("role", "img");
  made.setAttribute("aria-label", label);
  made.removeAttribute("aria-hidden");
  const stroke = document.createElementNS(SVG, "path");
  stroke.setAttribute("d", line);
  stroke.setAttribute("class", "line");
  made.append(stroke);
  return made;
}
