import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/** The same tests against the dev server, which shows `store` and `map` on `window`. Use PORT as in the main config. */
const port = Number(process.env.PORT ?? 5199);

export default defineConfig({
  ...base,
  webServer: { command: `npx vite --port ${port} --strictPort`, url: `http://localhost:${port}`, reuseExistingServer: false },
});
