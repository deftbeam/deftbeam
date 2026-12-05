import { test as base, expect, type Browser, type Page } from "@playwright/test";

import { latestEmailLink } from "./outbox";

export { expect };

export const PASSWORD = "correct horse battery";

// Better Auth rate-limits auth endpoints per client IP in production builds (sign-up and
// sign-in allow only a few requests per 10 seconds). Every browser context gets its own IP,
// read from x-forwarded-for, so parallel tests don't throttle each other and the real limiter
// stays on.
function randomIp() {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  return `10.${octet()}.${octet()}.${octet()}`;
}

export const test = base.extend({
  // (The callback is usually called `use`; renamed so the React hooks lint rule leaves it alone.)
  context: async ({ context }, provide) => {
    await context.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
    // Anything the Content Security Policy blocks fails the test: a feature that loads from
    // another origin needs its entry in src/lib/security/csp-sources.ts.
    const blocked: string[] = [];
    context.on("console", (message) => {
      if (/Content Security Policy/.test(message.text())) blocked.push(message.text());
    });
    await provide(context);
    expect(blocked, "blocked by the Content Security Policy").toEqual([]);
  },
});

/** A second, independent browser session (another person), with its own IP. */
export async function newPerson(browser: Browser): Promise<Page> {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    extraHTTPHeaders: { "x-forwarded-for": randomIp() },
  });
  return context.newPage();
}

// The message box above each form. Plain role queries also match the button spinner and
// Next.js's route announcer, and Next.js keeps the previous page mounted but hidden for instant
// back-navigation, so match visible message boxes only.
export const formMessage = (page: Page) =>
  page.locator('[data-slot="alert"]').filter({ visible: true });
/** A toast (components/ui/sonner.tsx) showing this text: a quick result at the top of the page. */
export const toastWith = (page: Page, text: string | RegExp) =>
  page.locator("[data-sonner-toast]").filter({ hasText: text }).first();
export const formError = (page: Page) =>
  page.locator('[data-slot="alert"][role="alert"]').filter({ visible: true });

export type TestUser = { name: string; email: string };

/**
 * Fills and submits the sign-up form on the current page (go to /sign-up first). Visible fields
 * only: after a client-side navigation from sign-in, Next.js keeps that page (and its Email and
 * Password fields) mounted but hidden.
 */
export async function submitSignUp(page: Page, { name, email }: TestUser) {
  const field = (label: string) =>
    page.getByLabel(label, { exact: true }).filter({ visible: true });
  await field("Name").fill(name);
  await field("Email").fill(email);
  await field("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(formMessage(page)).toContainText("Check your inbox");
}

export async function signUp(page: Page, user: TestUser) {
  await page.goto("/sign-up");
  await submitSignUp(page, user);
}

/** Signs up and opens the confirmation link. New users land on "Create an organization". */
export async function signUpAndVerify(page: Page, user: TestUser) {
  await signUp(page, user);
  await page.goto(await latestEmailLink(user.email, /Confirm your email/));
  await expect(page).toHaveURL(/\/organizations\/new$/);
}

export async function createOrganization(page: Page, name: string) {
  await page.getByLabel("Organization name").fill(name);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
}

/** A verified user who owns an organization, signed in on the dashboard. */
export async function signUpWithOrganization(page: Page, user: TestUser, organization: string) {
  await signUpAndVerify(page, user);
  await createOrganization(page, organization);
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
}
