import { defineConfig, devices } from "@playwright/test";

/** Agents that work side by side each set their own PORT. */
const port = Number(process.env.PORT ?? 5199);

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: `http://localhost:${port}`, ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
  webServer: {
    // The built page, so tests also run while a dev server is open.
    command: `npx vite build && npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
});
