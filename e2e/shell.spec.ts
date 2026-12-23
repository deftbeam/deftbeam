import { expect, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

test("the dashboard summarizes the organization", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Dash Board", email: uniqueEmail("dash") }, "Dash Co");
  const overview = page.getByRole("region", { name: "Overview" });
  await expect(overview).toContainText("Free");
  await expect(overview).toContainText("1 of 3");
  await expect(overview).toContainText("0 of 3");
});

test("the sidebar navigates and highlights the current section", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Nav User", email: uniqueEmail("nav") }, "Nav Co");
  const nav = page.getByRole("list", { name: "Main navigation" });

  await nav.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(nav.getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings\/organization$/);
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
});

test("on a phone the sidebar opens as an overlay and closes after navigating", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUpWithOrganization(
    page,
    { name: "Phone User", email: uniqueEmail("phone") },
    "Phone Co",
  );

  const nav = page.getByRole("list", { name: "Main navigation" });
  await expect(nav).toBeHidden();
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect(nav).toBeVisible();

  await nav.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(nav).toBeHidden();
});

// The sidebar once swapped its markup for the phone drawer while the page was still hydrating:
// every phone visit failed hydration (React error #418) and rebuilt the page in the browser.
test("on a phone a signed-in page hydrates without errors", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUpWithOrganization(
    page,
    { name: "Hydrate User", email: uniqueEmail("hydrate") },
    "Hydrate Co",
  );

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/dashboard");
  // Content inside the page's Suspense boundaries, so they have streamed in and hydrated.
  await expect(page.getByRole("region", { name: "Overview" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  // React's production hydration errors: #418 mismatch, #419 and #422 a Suspense boundary, #423
  // and #424 the root.
  expect(errors.filter((text) => /hydrat|#41[89]|#42[2-4]/i.test(text))).toEqual([]);

  // The drawer holds the sidebar's only copy of the navigation while it is open.
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect(
    page.getByRole("list", { name: "Main navigation", includeHidden: true }),
  ).toHaveCount(1);
});

// On a slow connection a click used to change nothing until the next page arrived.
test("a slow page change shows a progress bar until the page is there", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  // Everything the router asks about the next page, prefetches included, waits.
  await page.route(/\/pricing\?.*_rsc=/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/");
  const bar = page.locator('[data-slot="navigation-progress"]');
  await expect(bar).toHaveCount(0);

  await page
    .getByRole("banner")
    .getByRole("link", { name: "Pricing", exact: true })
    .filter({ visible: true })
    .click();
  await expect(bar).toHaveAttribute("data-state", "loading");
  await expect(page).toHaveURL(/\/$/);

  release();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(bar).toHaveAttribute("data-state", "done");
  await expect(bar).toHaveCSS("opacity", "0");

  // Going back is instant, and doesn't bring back the bar of the page it returns to.
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(bar).toHaveCount(0);
});

// A redirect back never changes the address, so a bar that watched the address appeared after the
// page was already there, and stayed.
test("no progress bar is left after a redirect back or a language switch", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Bar User", email: uniqueEmail("bar") }, "Bar Co");
  const loading = page.locator('[data-slot="navigation-progress"][data-state="loading"]');
  await page.goto("/settings/organization");
  await page.waitForLoadState("networkidle");

  // /settings redirects to the page it's asked from.
  const redirected = page.waitForResponse((response) => /\/settings(\?.*)?$/.test(response.url()));
  await page.evaluate(() => {
    (window as unknown as { next: { router: { push(href: string): void } } }).next.router.push(
      "/settings",
    );
  });
  await redirected;
  await page.waitForLoadState("networkidle");
  // Longer than the bar waits before it shows.
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/settings\/organization$/);
  await expect(loading).toHaveCount(0);

  await page.getByRole("button", { name: "Language" }).filter({ visible: true }).first().click();
  await page.getByRole("menuitemradio", { name: "简体中文" }).click();
  await expect(page).toHaveURL(/\/zh\/settings\/organization$/);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  await expect(loading).toHaveCount(0);
});
