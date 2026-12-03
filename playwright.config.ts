import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://localhost:3000",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: [
    {
      command:
        "node node_modules/vite/bin/vite.js --config tests/canvas/vite.config.mts",
      url: "http://127.0.0.1:4182",
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
    {
      command: "npm run start -w @collabai/frontend",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
      timeout: 90000,
    },
  ],
});
