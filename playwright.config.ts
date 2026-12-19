import { defineConfig } from "@playwright/test";

// The browser tests: the flow canvas, the forms, a prx page and the app shell in their
// showcase pages, at a phone's width (with touch) and a desktop's, in each engine.
// npm run test:browser.
const port = Number(process.env.SHOWCASE_PORT ?? 8987);
const engines = ["chromium", "firefox", "webkit"] as const;
const widths = [
  { name: "390", viewport: { width: 390, height: 844 }, hasTouch: true },
  { name: "1280", viewport: { width: 1280, height: 800 }, hasTouch: false },
];

export default defineConfig({
  testDir: "test/browser",
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  reporter: [["list"]],
  timeout: 60_000,
  use: { baseURL: `http://127.0.0.1:${port}/examples/showcase/` },
  webServer: {
    command: `npx vite --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}/examples/showcase/flow.html`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
  projects: engines.flatMap((browserName) =>
    widths.map((w) => ({
      name: `${browserName}-${w.name}`,
      use: { browserName, viewport: w.viewport, hasTouch: w.hasTouch },
    })),
  ),
});
