import type { Page } from "@playwright/test";

import { expect, formError, test } from "../e2e/support/fixtures";

// The public demo (DEMO_MODE): `pnpm test:e2e:demo`, see playwright.demo.config.ts. Each test
// runs as its own visitor (its own IP address, from the fixtures), so the per-visitor limit counts
// only its own sandboxes.

async function startDemo(page: Page) {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Start the live demo" }).click();
}

test("a visitor goes from the home page into a sandbox full of sample data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Try the live demo" }).first().click();
  await expect(page).toHaveURL(/\/demo$/);

  await page.getByRole("button", { name: "Start the live demo" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Welcome, Alex Morgan" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Live demo" })).toContainText(
    "deleted in 24 hours",
  );
  await expect(page.getByRole("link", { name: "Get the code" })).toHaveAttribute(
    "href",
    "https://example.com/get-the-code",
  );
  await expect(page.getByRole("list", { name: "Things to try" })).toBeVisible();
  // The demo's own tour replaces the "Get started" card.
  await expect(page.getByRole("list", { name: "Get started" })).toHaveCount(0);

  await page.goto("/projects");
  await expect(page.getByTestId("usage-projects")).toHaveText("2 of 3 projects on the Free plan");
  await expect(page.getByRole("list", { name: "Projects" })).toContainText("Warehouse robot v2");

  await page.goto("/settings/members");
  await expect(page.getByRole("list", { name: "Members" })).toContainText("Maya Chen");
  await expect(page.getByRole("list", { name: "Pending invitations" })).toContainText("diego");

  await page.goto("/settings/billing");
  await expect(page.getByText("Nothing is charged")).toBeVisible();
});

test("there are no accounts to create or sign into", async ({ page }) => {
  for (const path of ["/sign-up", "/sign-in"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "This is a live demo" })).toBeVisible();
    await expect(page.getByLabel("Password")).toHaveCount(0);
  }
  await page.goto("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toHaveCount(0);
});

test("every email can be previewed", async ({ page }) => {
  await page.goto("/demo/emails");
  await expect(page.locator("iframe")).toHaveCount(8);
  await expect(
    page.getByRole("heading", { name: "Maya Chen invited you to Acme Robotics" }),
  ).toBeVisible();
});

test("one visitor can start only a few sandboxes an hour", async ({ page }) => {
  for (let started = 0; started < 5; started++) {
    await startDemo(page);
    await expect(page).toHaveURL(/\/dashboard$/);
  }
  await startDemo(page);
  await expect(formError(page)).toContainText("several demos in the last hour");
});
