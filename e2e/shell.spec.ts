import type { Page } from "@playwright/test";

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

// An upright iPad once kept the full sidebar, a third of its width, and squeezed every page.
test("the sidebar stays open on a landscape tablet and is a drawer on an upright one", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await signUpWithOrganization(
    page,
    { name: "Tablet User", email: uniqueEmail("tablet") },
    "Tablet Co",
  );
  const nav = page.getByRole("list", { name: "Main navigation" });
  await expect(nav).toBeVisible();

  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(nav).toBeHidden();
  const main = await page.getByRole("main").boundingBox();
  expect(main).toMatchObject({ x: 0, width: 768 });

  const trigger = page.getByRole("button", { name: "Toggle Sidebar" });
  await expect
    .poll(async () => (await trigger.boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(36);
  await expect
    .poll(async () => (await trigger.boundingBox())?.height ?? 0)
    .toBeGreaterThanOrEqual(36);
  await trigger.click();
  await expect(nav).toBeVisible();
  await nav.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(nav).toBeHidden();
});

test("collapsing the desktop sidebar persists across reloads", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await signUpWithOrganization(
    page,
    { name: "Collapse User", email: uniqueEmail("collapse") },
    "Collapse Co",
  );
  const trigger = page.getByRole("main").getByRole("button", { name: "Toggle Sidebar" });
  // While the page streams in, a second sidebar can be in the document, hidden.
  const sidebar = page.locator('[data-slot="sidebar"]').filter({ visible: true });
  await expect(page.getByRole("region", { name: "Overview" })).toBeVisible();
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
  await expect(trigger).toHaveAttribute("data-state", "expanded");

  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await trigger.click();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  await expect(trigger).toHaveAttribute("data-state", "collapsed");

  // Every width the sidebar is drawn at from the first frame on: it must never show open first.
  await page.addInitScript(() => {
    const widths = new Set<number>();
    Object.assign(window, { sidebarWidths: widths });
    const sample = () => {
      for (const gap of document.querySelectorAll('[data-slot="sidebar-gap"]')) {
        if (gap.getClientRects().length > 0) {
          widths.add(Math.round(gap.getBoundingClientRect().width));
        }
      }
      requestAnimationFrame(sample);
    };
    sample();
  });
  await page.reload();
  await expect(page.getByRole("region", { name: "Overview" })).toBeVisible();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  await expect(trigger).toHaveAttribute("data-state", "collapsed");
  // The saved state shows before React hydrates, when a click would still be lost. Hydrating removes
  // the script that applied it.
  await expect(trigger.locator("script")).toHaveCount(0);
  expect(errors.filter((text) => /hydrat|#41[89]|#42[2-4]/i.test(text))).toEqual([]);
  const widths = await page.evaluate(() => [
    ...(window as unknown as { sidebarWidths: Set<number> }).sidebarWidths,
  ]);
  expect(widths).toEqual([48]);

  await trigger.click();
  await expect(sidebar).toHaveAttribute("data-state", "expanded");

  await page.reload();
  await expect(page.getByRole("region", { name: "Overview" })).toBeVisible();
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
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

/** Goes to an address no link on the page leads to, as `router.push()` in a component does. */
const routerPush = (page: Page, href: string) =>
  page.evaluate((to) => {
    (window as unknown as { next: { router: { push(href: string): void } } }).next.router.push(to);
  }, href);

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
  // Windows' high contrast mode replaces backgrounds with the page's own color.
  await page.emulateMedia({ forcedColors: "active" });
  await expect(bar).not.toHaveCSS(
    "background-color",
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
  );
  await page.emulateMedia({ forcedColors: "none" });

  release();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(bar).toHaveAttribute("data-state", "done");
  await expect(bar).toHaveCSS("opacity", "0");

  // Going back is instant, and doesn't bring back the bar of the page it returns to.
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  // Longer than the bar waits before it shows.
  await page.waitForTimeout(500);
  await expect(bar).toHaveCount(0);
});

// When the page's data can't be read, Next.js hands the address to the browser, which may stay: the
// address is a download, or the visitor presses Stop.
test("the progress bar goes when the browser stays on the page", async ({ page }) => {
  // The bar gives up after 30 seconds; here after 3.
  await page.addInitScript(() => {
    const wait = window.setTimeout;
    window.setTimeout = ((run: () => void, ms?: number) =>
      wait(run, ms === 30_000 ? 3_000 : ms)) as typeof window.setTimeout;
  });
  const bar = page.locator('[data-slot="navigation-progress"]');
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  let fail = () => {};
  const failed = new Promise<void>((resolve) => (fail = resolve));
  await page.route(/\/pricing\?.*stay=1/, async (route) => {
    if (!route.request().headers()["rsc"]) return route.fulfill({ status: 204 });
    await failed;
    await route.abort();
  });
  const stayed = page.waitForResponse((response) => response.status() === 204);
  await routerPush(page, "/pricing?stay=1");
  await expect(bar).toHaveAttribute("data-state", "loading");
  fail();
  await stayed;
  // Read directly: locators wait for the page load that never comes.
  await expect
    .poll(() =>
      page.evaluate(() => document.querySelectorAll('[data-slot="navigation-progress"]').length),
    )
    .toBe(0);
});

// The browser keeps a page it leaves, bar included, and shows it again on Back.
test("a page the browser brings back shows no progress bar", async ({ page }) => {
  const bar = page.locator('[data-slot="navigation-progress"]');
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.route(/\/pricing\?.*_rsc=/, () => {});
  await routerPush(page, "/pricing?slow=1");
  await expect(bar).toHaveAttribute("data-state", "loading");
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
  );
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
  const settings = /\/settings(\?.*)?$/;
  const redirected = page.waitForResponse((response) => settings.test(response.url()));
  await routerPush(page, "/settings");
  await redirected;
  await page.waitForLoadState("networkidle");
  // Longer than the bar waits before it shows.
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/settings\/organization$/);
  await expect(loading).toHaveCount(0);

  // The same, slow enough for the bar to show.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(settings, async (route) => {
    await held;
    await route.continue();
  });
  await routerPush(page, "/settings?slow=1");
  await expect(loading).toHaveCount(1);
  release();
  await expect(loading).toHaveCount(0);
  await expect(page).toHaveURL(/\/settings\/organization(\?slow=1)?$/);

  await page.getByRole("button", { name: "Language" }).filter({ visible: true }).first().click();
  await page.getByRole("menuitemradio", { name: "简体中文" }).click();
  await expect(page).toHaveURL(/\/zh\/settings\/organization(\?slow=1)?$/);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  await expect(loading).toHaveCount(0);
});
