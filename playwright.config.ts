import { defineConfig, devices } from "@playwright/test";

import { CAPTCHA_SERVERS, captchaServerEnv, captchaUrl } from "./e2e/support/captcha";
import { e2eDatabaseEnv, prepareE2eDatabase } from "./e2e/support/database";
import { testModules } from "./e2e/support/modules";

const port = Number(process.env.PORT ?? 3000);
const baseURL = `http://localhost:${port}`;

const appEnv = {
  // A database of the tests' own, never the development one (e2e/support/database.ts).
  ...e2eDatabaseEnv,
  // Email links and Better Auth's origin check must point at the test server's port.
  NEXT_PUBLIC_APP_URL: baseURL,
  // The tests read verification and reset links from .outbox/.
  EMAIL_TRANSPORT: "outbox",
  // Error reports go to .outbox/errors/, where e2e/monitoring.spec.ts reads them.
  ERROR_REPORTING: "outbox",
  // Analytics events go to .outbox/analytics/, where e2e/analytics.spec.ts reads them.
  ANALYTICS_PROVIDER: "outbox",
  // A .env set up to try the public demo would turn this server into one (no sign-up
  // form); the demo has its own tests (playwright.demo.config.ts).
  DEMO_MODE: "false",
  // Bot protection off, as in local development; e2e/captcha.spec.ts has servers with it on.
  CAPTCHA_PROVIDER: "none",
  // The billing tests pay with the local provider's test card: a .env set up for Stripe's
  // sandbox would send them to Stripe, which they can't drive.
  BILLING_PROVIDER: "local",
  // Sign-in providers with placeholder credentials, enough to check where their buttons
  // lead.
  GOOGLE_CLIENT_ID: "e2e-google",
  GOOGLE_CLIENT_SECRET: "e2e",
  GITHUB_CLIENT_ID: "e2e-github",
  GITHUB_CLIENT_SECRET: "e2e",
  ...Object.assign({}, ...testModules.map((module) => module.appEnv)),
};

// Never an app server that's already there: it would most likely be `pnpm dev`, whose database isn't
// the tests' own, so they'd fill it with their accounts and test another build. Stop it, or set PORT
// to a free one. E2E_REUSE_SERVER=1 is for a server started to be tested, such as the Docker image.
const reuseServers = process.env.E2E_REUSE_SERVER === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // A test keeps more than one core busy (its browser, plus the app server and Postgres working
  // for it), so Playwright's default of half the logical cores overloads the machine: on 16
  // logical cores, 8 workers took longer than 4 and timed out a different long test each run
  // (docs/pitfalls.md, "End-to-end tests"). CI asks for 2: GitHub's runners have 4 cores for a
  // public repository (where 2 is the default anyway) but 2 for a private one, where the default
  // of half the cores runs every test on 1 worker and the suite takes twice as long.
  workers: process.env.CI ? 2 : "25%",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  // The parallel browsers and the app server share one machine's CPU, so a navigation can take a
  // few seconds while other tests run. The 5-second default made assertions fail on busy machines
  // before the page had finished loading.
  expect: { timeout: 10_000 },
  // For the same reason a whole test gets 60 seconds instead of 30: journeys that sign up,
  // subscribe and then try a feature took 20-30 seconds at full parallelism, and timed out at a
  // different step each run (docs/pitfalls.md, "End-to-end tests").
  timeout: 60_000,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    // Servers modules' tests need, like a stand-in sign-in provider.
    ...testModules.flatMap((module) =>
      (module.servers ?? []).map((server) => ({ ...server, reuseExistingServer: !process.env.CI })),
    ),
    {
      // Tests run against a production build so they catch build-only failures too.
      command: `${prepareE2eDatabase} && pnpm build && pnpm start --port ${port}`,
      url: baseURL,
      reuseExistingServer: reuseServers,
      // The build is part of this, and one that shares the machine with another takes over three minutes.
      timeout: 420_000,
      env: appEnv,
    },
    // The bot check's servers (e2e/support/captcha.ts). Playwright starts servers one after
    // another, so these run the build the server above has just made.
    ...(Object.keys(CAPTCHA_SERVERS) as (keyof typeof CAPTCHA_SERVERS)[]).map((server) => ({
      command: `pnpm start --port ${CAPTCHA_SERVERS[server].port}`,
      url: captchaUrl(server),
      reuseExistingServer: reuseServers,
      timeout: 60_000,
      env: { ...appEnv, ...captchaServerEnv(server) },
    })),
  ],
});
