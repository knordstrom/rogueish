import { defineConfig, devices } from "@playwright/test";

// Chromium runs the full e2e suite; Firefox and WebKit run only the focused
// cross-browser release smoke at both release viewports.
const releaseSmoke = /releaseSmoke\.spec\.ts$/;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "1024x768",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1024, height: 768 } },
    },
    {
      name: "1440x900",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "firefox-1024x768",
      testMatch: releaseSmoke,
      use: { ...devices["Desktop Firefox"], viewport: { width: 1024, height: 768 } },
    },
    {
      name: "firefox-1440x900",
      testMatch: releaseSmoke,
      use: { ...devices["Desktop Firefox"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "webkit-1024x768",
      testMatch: releaseSmoke,
      use: { ...devices["Desktop Safari"], viewport: { width: 1024, height: 768 } },
    },
    {
      name: "webkit-1440x900",
      testMatch: releaseSmoke,
      use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      command: "pnpm --filter @rogueish/server start",
      url: "http://127.0.0.1:3100/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        HOST: "127.0.0.1",
        PORT: "3100",
        ROGUEISH_DB_PATH: ":memory:",
        ROGUEISH_MAX_SLOTS: "3",
      },
    },
    {
      command: "pnpm preview",
      url: "http://127.0.0.1:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ROGUEISH_API_URL: "http://127.0.0.1:3100",
      },
    },
  ],
});
