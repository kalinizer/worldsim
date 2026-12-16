import "@fontsource/eb-garamond/latin-400-italic.css";
import "@fontsource/eb-garamond/latin-500.css";
import "@fontsource/eb-garamond/latin-600.css";
import "@fontsource/instrument-sans/latin-400.css";
import "@fontsource/instrument-sans/latin-500.css";
import "@fontsource/instrument-sans/latin-600.css";

/** The map draws text into a canvas, which does not wait for fonts by itself. */
export async function loadMapFonts(): Promise<void> {
  await Promise.allSettled(
    ["italic 400 17px", "500 14px", "600 20px"].map((style) => document.fonts.load(`${style} "EB Garamond"`)),
  );
}
