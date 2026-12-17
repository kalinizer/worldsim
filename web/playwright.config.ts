import { defineConfig, devices } from "@playwright/test";

/** Agents that work side by side each set their own PORT. */
const port = Number(process.env.PORT ?? 5199);

export default defineConfig({
  testDir: "e2e",
  // Every page draws 3D without a graphics card here, which keeps several processor cores busy.
  // Some tests measure speed, so they run one at a time.
  workers: 1,
  timeout: 60_000,
  use: { baseURL: `http://localhost:${port}`, ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
  webServer: {
    // The built page, so tests also run while a dev server is open.
    command: `npx vite build && npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
