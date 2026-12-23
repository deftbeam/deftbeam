import { expect, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

// The blog against a production build: posts are files in src/content/blog, and the example
// post exists in English and Chinese.

const EN_TITLE = "Writing posts for this blog";
const ZH_TITLE = "如何为这个博客写文章";

test("the blog lists its posts, and a post links to its translation", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Blog" }).click();
  await expect(page).toHaveURL(/\/blog$/);
  await expect(page.getByRole("heading", { name: "Blog", level: 1 })).toBeVisible();

  await page.getByRole("link", { name: EN_TITLE }).click();
  await expect(page.getByRole("heading", { name: EN_TITLE, level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Where posts live" })).toBeVisible();
  // The list stays mounted, hidden, for back-navigation and shows the same line.
  await expect(page.getByText(/The team · \d+ min read/).filter({ visible: true })).toBeVisible();

  await page.getByRole("link", { name: "Read in 简体中文" }).click();
  await expect(page).toHaveURL(/\/zh\/blog\/writing-posts$/);
  await expect(page.getByRole("heading", { name: ZH_TITLE, level: 1 })).toBeVisible();
  // Links inside a post keep its language.
  await expect(
    page.getByRole("link", { name: "/blog/writing-posts", exact: true }),
  ).toHaveAttribute("href", "/zh/blog/writing-posts");
  await page.getByRole("link", { name: "← 全部文章" }).click();
  await expect(page).toHaveURL(/\/zh\/blog$/);
  await expect(page.getByRole("link", { name: ZH_TITLE })).toBeVisible();
});

test("drafts and unknown addresses aren't served by a production build", async ({ page }) => {
  await page.goto("/blog");
  await expect(page.getByText("A draft: only pnpm dev shows this post")).toHaveCount(0);
  for (const path of ["/blog/draft-example", "/blog/no-such-post"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  }
});

test("each language has an RSS feed, and posts are in the sitemap", async ({ request }) => {
  const feed = await request.get("/blog/feed");
  expect(feed.status()).toBe(200);
  expect(feed.headers()["content-type"]).toContain("application/rss+xml");
  const english = await feed.text();
  expect(english).toContain(`<title>${EN_TITLE}</title>`);
  expect(english).not.toContain("draft-example");

  const chinese = await (await request.get("/zh/blog/feed")).text();
  expect(chinese).toContain(`<title>${ZH_TITLE}</title>`);
  expect(chinese).toContain("<language>zh-CN</language>");

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toMatch(/<loc>[^<]*\/blog\/writing-posts<\/loc>/);
  expect(sitemap).toMatch(/<loc>[^<]*\/zh\/blog\/writing-posts<\/loc>/);
  expect(sitemap).not.toContain("draft-example");
});

test("signed in, the header still leads to the blog", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Bea Reader", email: uniqueEmail("blog") },
    `Blog Co ${Date.now()}`,
  );
  await page.goto("/pricing");
  await page.getByRole("navigation", { name: "Site" }).getByRole("link", { name: "Blog" }).click();
  await expect(page.getByRole("heading", { name: "Blog", level: 1 })).toBeVisible();
  await page.getByRole("banner").getByRole("link", { name: "Get started" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("on a phone the header fits, and the footer links to the blog", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  // Signed out shows the widest header: "Sign in" and "Get started" next to the links.
  const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  const tooWide =
    "The page is wider than a 375px phone, so it scrolls sideways. Find the element sticking out " +
    "at that width (the header's links and buttons are the usual ones) and let it shrink or wrap.";
  expect(await pageWidth(), tooWide).toBeLessThanOrEqual(375);
  // The product's own name fits, on the narrowest common phone too.
  const name = page.getByRole("banner").getByRole("link").first().locator("span").last();
  await page.setViewportSize({ width: 360, height: 812 });
  expect(
    await name.evaluate((element) => element.scrollWidth - element.clientWidth),
    "The header cuts off site.name on a phone. Shorten the name, or hide something else there.",
  ).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 375, height: 812 });
  // A renamed product: a longer name is cut off, never pushes the buttons off the screen.
  await name.evaluate((element) => {
    element.textContent = "A much longer product name than this one";
  });
  expect(await pageWidth(), `With a long site.name: ${tooWide}`).toBeLessThanOrEqual(375);
  await page.getByRole("contentinfo").getByRole("link", { name: "Blog" }).click();
  await expect(page).toHaveURL(/\/blog$/);
  // The example post names a long file path, which wraps.
  await page.goto("/blog/writing-posts");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await pageWidth(), tooWide).toBeLessThanOrEqual(375);
});
