import { expect, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

// The changelog against a production build: entries are files in src/content/changelog, and the
// example entry exists in English and Chinese, with an English draft beside it.

const EN_TITLE = "A changelog for what's new";
const ZH_TITLE = "用更新日志告诉大家有什么新变化";
const ANCHOR = "2026-11-11-changelog";

test("the footer leads to the changelog, with every entry in full", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Changelog" }).click();
  await expect(page).toHaveURL(/\/changelog$/);
  await expect(page.getByRole("heading", { name: "Changelog", level: 1 })).toBeVisible();

  const entry = page.locator(`article[id="${ANCHOR}"]`);
  await expect(entry.getByRole("heading", { name: EN_TITLE, level: 2 })).toBeVisible();
  await expect(entry.getByText("November 11, 2026")).toBeVisible();
  await expect(entry.getByText("New", { exact: true })).toBeVisible();
  // The text is there in full, not a summary.
  await expect(entry.getByText(/lists what changed in the product, newest first/)).toBeVisible();
  // A production build leaves drafts out.
  await expect(page.getByText("A draft: only pnpm dev shows this entry")).toHaveCount(0);
});

test("the Chinese changelog has its own entries, and links in them keep the language", async ({
  page,
}) => {
  await page.goto("/zh/changelog");
  await expect(page.getByRole("heading", { name: "更新日志", level: 1 })).toBeVisible();
  const entry = page.locator(`article[id="${ANCHOR}"]`);
  await expect(entry.getByRole("heading", { name: ZH_TITLE, level: 2 })).toBeVisible();
  await expect(entry.getByText("新增", { exact: true })).toBeVisible();
  await expect(entry.getByText("2026年11月11日")).toBeVisible();
  await expect(entry.getByRole("link", { name: "RSS 订阅" })).toHaveAttribute(
    "href",
    "/zh/changelog/feed",
  );
});

test("each language has a feed linking to the entries, and the page is in the sitemap", async ({
  request,
}) => {
  const feed = await request.get("/changelog/feed");
  expect(feed.status()).toBe(200);
  expect(feed.headers()["content-type"]).toContain("application/rss+xml");
  const english = await feed.text();
  expect(english).toContain(`<title>${EN_TITLE.replace("'", "&#39;")}</title>`);
  expect(english).toMatch(new RegExp(`<link>[^<]*/changelog#${ANCHOR}</link>`));
  expect(english).toContain("<category>New</category>");
  expect(english).not.toContain("draft-example");

  const chinese = await (await request.get("/zh/changelog/feed")).text();
  expect(chinese).toContain(`<title>${ZH_TITLE}</title>`);
  expect(chinese).toMatch(new RegExp(`<link>[^<]*/zh/changelog#${ANCHOR}</link>`));
  expect(chinese).toContain("<language>zh-CN</language>");

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toMatch(/<loc>[^<]*\/changelog<\/loc>/);
  expect(sitemap).toMatch(/<loc>[^<]*\/zh\/changelog<\/loc>/);
});

test("signed in, What's new in the sidebar leads to the changelog", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Wren News", email: uniqueEmail("changelog") },
    `Changelog Co ${Date.now()}`,
  );
  await page.getByRole("list", { name: "Help" }).getByRole("link", { name: "What's new" }).click();
  await expect(page).toHaveURL(/\/changelog$/);
  await expect(page.getByRole("heading", { name: EN_TITLE, level: 2 })).toBeVisible();
});
