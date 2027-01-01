import { defineConfig, devices } from "@playwright/test";

import { e2eDatabaseEnv, prepareE2eDatabase } from "./e2e/support/database";

// A deployment without billing (BILLING_PROVIDER=none, docs/billing.md): its own server, so its
// tests have their own config and folder: `pnpm test:e2e:no-billing`. Run it after
// `pnpm test:e2e`, not alongside: both build into .next. Timeouts match playwright.config.ts, for
// the same reasons.
const port = Number(process.env.PORT ?? 3100);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e-no-billing",
  fullyParallel: true,
  // Fewer workers than Playwright's default locally, 2 in CI, as in playwright.config.ts.
  workers: process.env.CI ? 2 : "25%",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  expect: { timeout: 10_000 },
  timeout: 60_000,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `${prepareE2eDatabase} && pnpm build && pnpm start --port ${port}`,
    url: baseURL,
    // As in playwright.config.ts: never a server that's already there.
    reuseExistingServer: false,
    timeout: 420_000,
    env: {
      // The tests' own database, as in playwright.config.ts.
      ...e2eDatabaseEnv,
      NEXT_PUBLIC_APP_URL: baseURL,
      EMAIL_TRANSPORT: "outbox",
      BILLING_PROVIDER: "none",
      // As in playwright.config.ts: a .env set up for the demo mustn't make this server one.
      DEMO_MODE: "false",
    },
  },
});
