import type { Page } from "@playwright/test";

import { captchaUrl, TEST_TOKEN } from "./support/captcha";
import { expect, formError, formMessage, PASSWORD, signIn, test } from "./support/fixtures";
import { latestEmailLink, uniqueEmail } from "./support/outbox";

// Bot protection with Cloudflare Turnstile (CAPTCHA_PROVIDER, docs/auth.md), on servers using
// Cloudflare's test keys (e2e/support/captcha.ts).

// The browser loads Turnstile from Cloudflare and the server checks each token with it, so a
// network hiccup on the way fails these tests (seen once: "socket disconnected before secure TLS
// connection was established"). Only they depend on another site; they get retries of their own.
test.describe.configure({ retries: 2 });

/** The tokens the page sent with its requests to the auth endpoints, in order. */
function tokensSent(page: Page) {
  const tokens: (string | null)[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith("/api/auth/")) {
      tokens.push(request.headers()["x-captcha-response"] ?? null);
    }
  });
  return tokens;
}

test.describe("when the check passes", () => {
  test.use({ baseURL: captchaUrl("passes") });

  test("starting sign-up over checks again for the next address", async ({ page }) => {
    const tokens = tokensSent(page);
    const field = (label: string) => page.getByLabel(label, { exact: true });
    await page.goto("/sign-up");
    for (const prefix of ["captcha-typo", "captcha-right"]) {
      const email = uniqueEmail(prefix);
      await field("Name").fill("Captcha Again");
      await field("Email").fill(email);
      await field("Password").fill(PASSWORD);
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(formMessage(page)).toContainText(email);
      if (prefix === "captcha-typo") await page.getByRole("button", { name: "Start over" }).click();
    }
    expect(tokens).toEqual([TEST_TOKEN, TEST_TOKEN]);
  });

  test("every form sends a token, and nobody is asked anything", async ({ page }) => {
    const email = uniqueEmail("captcha");
    const tokens = tokensSent(page);
    const field = (label: string) =>
      page.getByLabel(label, { exact: true }).filter({ visible: true });

    await page.goto("/sign-up");
    await field("Name").fill("Captcha Passes");
    await field("Email").fill(email);
    await field("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(formMessage(page)).toContainText("Check your inbox");
    await page.goto(await latestEmailLink(email, /Confirm your email/));
    await expect(page).toHaveURL(/\/organizations\/new$/);
    await page.context().clearCookies();

    // A token works once, so the second request on the same page needs the next one.
    await signIn(page, email);
    await expect(page).toHaveURL(/\/organizations\/new$/);
    await page.context().clearCookies();

    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Email me a sign-in link instead" }).click();
    await field("Email").fill(email);
    const sendLink = page.getByRole("button", { name: "Email me a sign-in link", exact: true });
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = page.waitForResponse((r) => r.url().endsWith("/sign-in/magic-link"));
      await sendLink.click();
      expect((await response).status()).toBe(200);
    }
    await expect(formMessage(page)).toContainText(email);

    await page.goto("/forgot-password");
    await field("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(formMessage(page)).toContainText(email);

    expect(tokens.length).toBeGreaterThanOrEqual(5);
    expect(tokens.every((token) => token === TEST_TOKEN)).toBe(true);
  });
});

test.describe("when the check fails", () => {
  test.use({ baseURL: captchaUrl("fails") });

  test("the server refuses, and says so in the page's language", async ({ page }) => {
    const email = uniqueEmail("captcha-fails");
    await page.goto("/sign-up");
    const field = (label: string) =>
      page.getByLabel(label, { exact: true }).filter({ visible: true });
    await field("Name").fill("Captcha Fails");
    await field("Email").fill(email);
    await field("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(formError(page)).toHaveText(
      "The security check didn't pass. Reload the page and try again.",
    );

    await page.goto("/zh/forgot-password");
    await page.getByLabel("电子邮件", { exact: true }).fill(email);
    await page.getByRole("button", { name: /重置/ }).click();
    await expect(formError(page)).toHaveText("安全验证未通过，请刷新页面后重试。");
  });
});
