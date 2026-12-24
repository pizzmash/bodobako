import { defineConfig, devices } from "@playwright/test";

import { ports } from "./scripts/ports";

const { clientURL } = ports(true);

export default defineConfig({
  testDir: "./e2e/tests",
  fullyParallel: false, // マルチプレイヤーテストは順番に実行
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "list",
  snapshotPathTemplate: "{testDir}/../screenshots/{projectName}/{arg}{ext}",
  updateSnapshots: "none",
  timeout: 45_000,
  use: {
    baseURL: clientURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev -- --e2e",
    url: clientURL,
    reuseExistingServer: false,
    timeout: 75_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
