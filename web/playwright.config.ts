import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://localhost:5199", ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
  webServer: {
    // The built page, so tests also run while a dev server is open.
    command: "npx vite build && npx vite preview --port 5199 --strictPort",
    url: "http://localhost:5199",
    reuseExistingServer: false,
  },
});
