import { defineConfig, devices } from "@playwright/test";

/** Agents that work side by side each set their own PORT. */
const port = Number(process.env.PORT ?? 5199);

export default defineConfig({
  testDir: "e2e",
  // Some tests measure speed, so they run one at a time.
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${port}`,
    ...devices["Desktop Chrome"],
    viewport: { width: 1920, height: 1080 },
    // With the real graphics card, as in the game. Without one a year takes a third of a second to draw, and the
    // simulation waits for the map, so tests that play centuries run out of time. SOFT=1 tries it anyway.
    launchOptions: { args: process.env.SOFT ? [] : ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] },
  },
  webServer: {
    // The built page, so tests also run while a dev server is open.
    command: `npx vite build && npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
