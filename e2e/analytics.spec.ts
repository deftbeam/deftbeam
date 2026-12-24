import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import type { APIRequestContext, Page } from "@playwright/test";

import { site } from "../src/config/site";
import { expect, signUpWithOrganization, test, toastWith } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

// Product analytics with ANALYTICS_PROVIDER=outbox (set for the test server in
// playwright.config.ts): events land as JSON files in .outbox/analytics/ instead of PostHog.

const ANALYTICS_DIR = path.join(process.cwd(), ".outbox", "analytics");

type SentEvent = {
  event: string;
  distinctId: string;
  anonymous: boolean;
  organizationId?: string;
  properties: Record<string, unknown>;
};

async function sentEvents(): Promise<SentEvent[]> {
  const names = await readdir(ANALYTICS_DIR).catch(() => [] as string[]);
  const recent = names.sort().reverse().slice(0, 500);
  const texts = await Promise.all(
    recent.map((name) => readFile(path.join(ANALYTICS_DIR, name), "utf8").catch(() => "")),
  );
  return texts.filter(Boolean).map((text) => JSON.parse(text) as SentEvent);
}

/** The first event matching `match`, once it's written. */
async function eventWhere(match: (event: SentEvent) => boolean) {
  let found: SentEvent | undefined;
  await expect
    .poll(async () => {
      found = (await sentEvents()).find(match);
      return found !== undefined;
    })
    .toBe(true);
  return found!;
}

function postPageView(
  request: APIRequestContext,
  data: object,
  headers: Record<string, string> = {},
) {
  const baseURL = test.info().project.use.baseURL!;
  return request.post("/api/analytics", {
    data,
    headers: { origin: new URL(baseURL).origin, ...headers },
  });
}

/** The signed-in user's ID and active organization, from Better Auth's session endpoint. */
async function currentSession(page: Page) {
  const response = await page.request.get("/api/auth/get-session");
  const body = (await response.json()) as {
    user: { id: string };
    session: { activeOrganizationId: string };
  };
  return { userId: body.user.id, organizationId: body.session.activeOrganizationId };
}

test("a signed-out page view is anonymous and carries no query string", async ({ page }) => {
  const marker = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const response = await postPageView(page.request, {
    path: `/${marker}?token=s3cret#top`,
    referrer: "https://news.example.com/item?id=1",
  });
  expect(response.status()).toBe(204);

  const view = await eventWhere(
    (event) => event.event === "$pageview" && event.properties.$pathname === `/${marker}`,
  );
  expect(view.anonymous).toBe(true);
  expect(view.distinctId).toMatch(/^anon_/);
  expect(view.properties.$referring_domain).toBe("news.example.com");
  expect(JSON.stringify(view)).not.toContain("s3cret");
});

test("signing up, creating an organization and browsing are counted for that user", async ({
  page,
}) => {
  const email = uniqueEmail("analytics");
  await signUpWithOrganization(page, { name: "Ana Lytics", email }, `Ana Co ${Date.now()}`);
  const { userId, organizationId } = await currentSession(page);

  await eventWhere((event) => event.event === "signed_up" && event.distinctId === userId);
  const created = await eventWhere(
    (event) => event.event === "organization_created" && event.distinctId === userId,
  );
  expect(created.organizationId).toBe(organizationId);

  await page.goto("/dashboard");
  const view = await eventWhere(
    (event) =>
      event.event === "$pageview" &&
      event.distinctId === userId &&
      event.properties.$pathname === "/dashboard",
  );
  expect(view).toMatchObject({ anonymous: false, organizationId });
  // No name or email address in anything sent about this person.
  const theirs = (await sentEvents()).filter((event) => event.distinctId === userId);
  expect(JSON.stringify(theirs)).not.toContain(email);
  expect(JSON.stringify(theirs)).not.toContain("Ana Lytics");
});

test("someone who opts out, or whose browser declines tracking, isn't counted", async ({
  page,
  request,
}) => {
  await signUpWithOrganization(
    page,
    { name: "Otto Out", email: uniqueEmail("optout") },
    `Otto Co ${Date.now()}`,
  );
  await page.goto("/account");
  const section = page.locator("#analytics");
  await expect(section).toContainText(`how you use ${site.name}.`);
  await section.getByRole("checkbox", { name: /Include my usage/ }).uncheck();
  await section.getByRole("button", { name: "Save" }).click();
  await expect(toastWith(page, "Saved.")).toBeVisible();

  const optedOut = `/opted-out-${Date.now()}`;
  expect((await postPageView(page.request, { path: optedOut })).status()).toBe(204);
  const declined = `/declined-${Date.now()}`;
  expect((await postPageView(page.request, { path: declined }, { "sec-gpc": "1" })).status()).toBe(
    204,
  );

  // A control sent after them, signed out, arrives; by then the two above would have too.
  const control = `/control-${Date.now()}`;
  expect((await postPageView(request, { path: control })).status()).toBe(204);
  await eventWhere((event) => event.properties.$pathname === control);
  await page.waitForTimeout(1_000);
  const paths = (await sentEvents()).map((event) => event.properties.$pathname);
  expect(paths).not.toContain(optedOut);
  expect(paths).not.toContain(declined);
});

test("page views from another site are refused", async ({ request }) => {
  const response = await request.post("/api/analytics", {
    data: { path: "/pricing" },
    headers: { origin: "https://evil.example.com" },
  });
  expect(response.status()).toBe(403);
});
