import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import type { APIRequestContext } from "@playwright/test";

import { expect, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

// Error reporting with ERROR_REPORTING=outbox (set for the test server in playwright.config.ts):
// reports land as JSON files in .outbox/errors/ instead of going to Sentry.

const ERRORS_DIR = path.join(process.cwd(), ".outbox", "errors");

/** The report whose first exception's message contains `marker`, once it's written. */
async function reportContaining(marker: string) {
  let found: Record<string, unknown> | undefined;
  await expect
    .poll(async () => {
      const names = await readdir(ERRORS_DIR).catch(() => [] as string[]);
      for (const name of names.sort().reverse().slice(0, 200)) {
        const text = await readFile(path.join(ERRORS_DIR, name), "utf8").catch(() => "");
        if (text.includes(marker)) {
          found = JSON.parse(text);
          return true;
        }
      }
      return false;
    })
    .toBe(true);
  return found!;
}

function postError(request: APIRequestContext, data: object, headers: Record<string, string> = {}) {
  const baseURL = test.info().project.use.baseURL!;
  return request.post("/api/errors", {
    data,
    headers: { origin: new URL(baseURL).origin, ...headers },
  });
}

test("an error the browser reports is sent with who saw it, and no secrets", async ({ page }) => {
  const email = uniqueEmail("crash");
  await signUpWithOrganization(page, { name: "Cora Crash", email }, `Crash Co ${Date.now()}`);
  const marker = `boom-${Date.now()}`;

  const response = await postError(page.request, {
    name: "TypeError",
    message: `${marker} for ${email}`,
    stack: `TypeError: ${marker}\n    at onClick (http://localhost/_next/static/chunks/a.js:1:20)`,
    path: "/reset-password?token=s3cret&tab=2",
  });
  expect(response.status()).toBe(204);

  const report = await reportContaining(marker);
  expect(report).toMatchObject({
    source: "browser",
    level: "error",
    request: { method: "GET", path: "/reset-password?token=[filtered]&tab=2" },
    exceptions: [{ type: "TypeError", message: `${marker} for [email]` }],
  });
  const user = report.user as { id?: string; organizationId?: string; email?: string };
  expect(user.id).toBeTruthy();
  expect(user.organizationId).toBeTruthy();
  expect(JSON.stringify(report)).not.toContain(email);
  expect(JSON.stringify(report)).not.toContain("s3cret");
});

test("the reporting route refuses other sites, oversized and malformed reports, and floods", async ({
  page,
}) => {
  const valid = { name: "Error", message: `flood-${Date.now()}`, path: "/" };
  expect((await postError(page.request, valid, { origin: "https://evil.example" })).status()).toBe(
    403,
  );
  expect((await postError(page.request, { ...valid, stack: "x".repeat(20_000) })).status()).toBe(
    413,
  );
  expect((await postError(page.request, { message: "no name" })).status()).toBe(400);

  // Ten a minute from one address (a fresh one here); the eleventh is refused.
  const flooder = { "x-forwarded-for": `10.250.${Date.now() % 250}.${Date.now() % 199}` };
  const statuses = [];
  for (let i = 0; i < 11; i++) {
    statuses.push((await postError(page.request, valid, flooder)).status());
  }
  expect(statuses.slice(0, 10)).toEqual(Array(10).fill(204));
  expect(statuses[10]).toBe(429);
});
