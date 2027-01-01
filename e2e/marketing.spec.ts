import { site } from "../src/config/site";
import { isPlaceholderLegalPage } from "../src/features/marketing/legal";
import { formatPrice, PLANS } from "../src/lib/billing/plans";
import en from "../src/i18n/messages/en/core.json";
import { expect, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

// Indexed pages are checked for no `noindex`, not for no robots tag: the root layout states the
// default (`index, follow`) to carry other directives.
const NOINDEX = 'meta[name="robots"][content*="noindex" i]';

test("the landing page leads to sign-up and pricing", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(en.site.tagline);

  await page.getByRole("link", { name: "Get started free" }).first().click();
  await expect(page).toHaveURL(/\/sign-up$/);

  await page.goto("/");
  await page.getByRole("link", { name: "See pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
});

test("pricing shows every plan, monthly and yearly", async ({ page }) => {
  await page.goto("/pricing");
  const pro = page.getByRole("region", { name: "Pro plan" });
  await expect(page.getByRole("region", { name: "Free plan" })).toContainText(formatPrice(0, "en"));
  await expect(pro).toContainText(formatPrice(PLANS.pro.price!.monthly, "en"));
  await expect(pro).toContainText("/ month");
  await expect(page.getByRole("region", { name: "Business plan" })).toContainText(
    formatPrice(PLANS.business.price!.monthly, "en"),
  );

  await page.getByRole("radio", { name: /Yearly/ }).click();
  await expect(pro).toContainText(formatPrice(PLANS.pro.price!.yearly, "en"));
  await expect(pro).toContainText("/ year");

  // One stop for the Tab key, and the arrow keys choose, as in any radio group.
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "Monthly" })).toBeFocused();
  await expect(pro).toContainText("/ month");

  // A reload starts over, and the choice made before it can be made again.
  await page.keyboard.press("ArrowRight");
  await expect(pro).toContainText("/ year");
  await page.reload();
  await expect(page.getByRole("radio", { name: "Monthly" })).toBeChecked();
  await page.getByRole("radio", { name: /Yearly/ }).click();
  await expect(pro).toContainText("/ year");

  await page
    .getByRole("region", { name: "Free plan" })
    .getByRole("link", { name: "Start free" })
    .click();
  await expect(page).toHaveURL(/\/sign-up$/);
});

test("the header's account links lead signed-in visitors into the app", async ({ page }) => {
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Sign in" })).toBeVisible();

  await signUpWithOrganization(
    page,
    { name: "Back Again", email: uniqueEmail("header") },
    "Header Co",
  );
  // Public pages show everyone the same links, so they stay prerendered; the proxy sends a
  // visitor with a session on from the forms before they render.
  await page.goto("/");
  await header.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/");
  await header.getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("a sign-in link never sends a signed-in visitor to another site", async ({
  page,
  baseURL,
}) => {
  const port = new URL(baseURL!).port;
  // Having the cookie is enough: src/proxy.ts redirects before anything reads the session.
  await page
    .context()
    .addCookies([
      { name: `better-auth-${port}.session_token`, value: "any.session", url: baseURL! },
    ]);
  for (const path of ["//evil.example", "/a/..//evil.example", "/%2e%2e//evil.example"]) {
    for (const form of [
      "/sign-in?callbackUrl=",
      "/sign-up?signedIn=",
      "/zh/sign-in?callbackUrl=",
    ]) {
      const response = await page.request.get(form + encodeURIComponent(path), { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      const target = new URL(response.headers().location!, baseURL);
      expect(target.origin, form + path).toBe(new URL(baseURL!).origin);
      expect(target.pathname).toMatch(/^(\/zh)?\/dashboard$/);
    }
  }
});

test("a session that has ended gets the sign-in form, not a loop", async ({ page, baseURL }) => {
  const port = new URL(baseURL!).port;
  // A cookie the server no longer knows: expired or revoked elsewhere.
  await page.context().addCookies([
    {
      name: `better-auth-${port}.session_token`,
      value: "ended.session",
      url: baseURL!,
    },
  ]);
  await page.goto("/sign-up");
  await expect(page).toHaveURL(/\/sign-in\?session=ended$/);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});

test("signed-in visitors' start buttons lead into the app, not to a new account", async ({
  page,
}) => {
  await signUpWithOrganization(
    page,
    { name: "Returning Rae", email: uniqueEmail("start") },
    `Start Co ${Date.now()}`,
  );

  // The links are the same for everyone (the pages are prerendered); the proxy sends them on.
  await page.goto("/");
  await page.getByRole("link", { name: "Get started free" }).first().click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Paid plans are bought in Settings > Billing; the free plan is what they already have.
  await page.goto("/pricing");
  await page
    .getByRole("region", { name: "Business plan" })
    .getByRole("link", { name: "Start with Business" })
    .click();
  await expect(page).toHaveURL(/\/settings\/billing$/);
  await page.goto("/pricing");
  await page
    .getByRole("region", { name: "Free plan" })
    .getByRole("link", { name: "Start free" })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Typed or bookmarked, the forms send them on too.
  await page.goto("/sign-up");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/sign-in?callbackUrl=%2Fprojects");
  await expect(page).toHaveURL(/\/projects$/);
});

test("the footer's Contact shows the support address, not a mailto that may do nothing", async ({
  page,
}) => {
  await page.goto("/pricing");
  await page.getByRole("contentinfo").getByRole("button", { name: "Contact", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Contact us" });
  await expect(dialog).toContainText(site.supportEmail);
  await expect(dialog.getByRole("button", { name: "Copy address" })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open email app" })).toHaveAttribute(
    "href",
    `mailto:${site.supportEmail}`,
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("legal pages are reachable, and marked while they are placeholders", async ({ page }) => {
  // Visible: Next.js keeps the page just left mounted, notice included.
  const notice = page
    .getByText("This is template text, not legal advice.")
    .filter({ visible: true });
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Terms" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeVisible();
  await expect(notice).toHaveCount(isPlaceholderLegalPage("/terms") ? 1 : 0);

  await page.getByRole("contentinfo").getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeVisible();
  await expect(notice).toHaveCount(isPlaceholderLegalPage("/privacy") ? 1 : 0);
});

test("search engines get a sitemap, robots rules and share metadata", async ({ page, request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /dashboard");
  expect(robots).toContain("Disallow: /api/");
  expect(robots).toMatch(/Sitemap: http:\/\/localhost:\d+\/sitemap\.xml/);

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toMatch(/<loc>http:\/\/localhost:\d+\/pricing<\/loc>/);
  expect(sitemap).not.toContain("/dashboard");

  const image = await request.get("/opengraph-image");
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");

  await page.goto("/pricing");
  await expect(page).toHaveTitle(`Pricing | ${site.name}`);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/opengraph-image/,
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Simple plans/);
  await expect(page.locator(NOINDEX)).toHaveCount(0);
});

test("each public page shares its own title and one canonical address", async ({ page }) => {
  // A query string (the demo's buy links, a campaign's utm_*) points at the same canonical page.
  await page.goto("/pricing?utm_source=test");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /^http:\/\/localhost:\d+\/pricing$/,
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    `Pricing | ${site.name}`,
  );
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", /\/pricing$/);
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    /Simple plans/,
  );
  await expect(page.locator('link[rel="alternate"][hreflang="zh-CN"]')).toHaveAttribute(
    "href",
    /\/zh\/pricing$/,
  );

  await page.goto("/zh/pricing");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/zh\/pricing$/);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "zh_CN");
});

test("forms and template pages stay out of search results", async ({ page, request }) => {
  for (const path of ["/sign-in", "/sign-up"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  }
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).not.toContain("/sign-up");
  // The legal pages stay out until taken out of PLACEHOLDER_LEGAL_PAGES; then they're listed.
  for (const path of ["/terms", "/privacy"]) {
    const placeholder = isPlaceholderLegalPage(path);
    await page.goto(path);
    await expect(page.locator(NOINDEX)).toHaveCount(placeholder ? 1 : 0);
    expect(sitemap.includes(`${path}</loc>`)).toBe(!placeholder);
  }
});

test("browsers and search engines find the icons, and /en is never the address", async ({
  request,
}) => {
  for (const [path, type] of [
    ["/icon.svg", /image\/svg\+xml/],
    ["/favicon.ico", /image\/png/],
    ["/apple-touch-icon.png", /image\/png/],
  ] as const) {
    const icon = await request.get(path);
    expect(icon.status(), path).toBe(200);
    expect(icon.headers()["content-type"]).toMatch(type);
  }

  const prefixed = await request.get("/en/pricing", { maxRedirects: 0 });
  expect(prefixed.status()).toBe(308);
  expect(prefixed.headers()["location"]).toMatch(/\/pricing$/);
});

test("signed-in pages ask search engines not to index them", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "No Index", email: uniqueEmail("noindex") },
    "Hidden Co",
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("unknown pages show the 404 page", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
