import { expect, test } from "@playwright/test";

import { site } from "../src/config/site";
import en from "../src/i18n/messages/en/core.json";

test("home page renders", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(site.name);
  await expect(page.getByRole("heading", { level: 1, name: en.site.tagline })).toBeVisible();
});

test("dark mode toggle switches the theme and survives a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/\bdark\b/);

  await page.getByRole("button", { name: "Toggle dark mode" }).click();
  await expect(html).toHaveClass(/\bdark\b/);

  await page.reload();
  await expect(html).toHaveClass(/\bdark\b/);
});

test("health endpoint reports the database as reachable", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});
