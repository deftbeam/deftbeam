import { site } from "../src/config/site";
import en from "../src/i18n/messages/en/core.json";
import zh from "../src/i18n/messages/zh/core.json";
import {
  expect,
  formError,
  formMessage,
  newPerson,
  PASSWORD,
  signUpWithOrganization,
  test,
  toastWith,
} from "./support/fixtures";
import { latestEmailLink, uniqueEmail } from "./support/outbox";
import type { Page } from "@playwright/test";

/** Signs up on the Chinese pages, confirms the email and creates an organization. */
async function signUpInChinese(page: Page, name: string, email: string, organization: string) {
  await page.goto("/zh/sign-up");
  await page.getByLabel("姓名").fill(name);
  await page.getByLabel("电子邮件").fill(email);
  await page.getByLabel("密码", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "创建账户" }).click();
  await expect(formMessage(page)).toContainText("请查收邮件");

  // The confirmation email is in Chinese and its link keeps the language.
  await page.goto(await latestEmailLink(email, /^确认你的电子邮件$/));
  await expect(page).toHaveURL(/\/zh\/organizations\/new$/);
  await page.getByLabel("组织名称").fill(organization);
  await page.getByRole("button", { name: "创建组织" }).click();
  await expect(page).toHaveURL(/\/zh\/dashboard$/);
  await expect(page.getByRole("heading", { name: `欢迎，${name}` })).toBeVisible();
}

test.describe("a visitor whose browser prefers Chinese", () => {
  test.use({ locale: "zh-CN" });

  test("gets the Chinese site, and English stays one click away", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/zh$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(page.getByRole("heading", { name: zh.site.tagline })).toBeVisible();

    await page.getByRole("button", { name: "语言" }).click();
    await page.getByRole("menuitemradio", { name: "English" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: en.site.tagline })).toBeVisible();

    // The choice sticks: a plain path stays in English despite the browser's preference.
    await page.goto("/pricing");
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test("switching language keeps the page and its query", async ({ page }) => {
  await page.goto("/sign-in?callbackUrl=%2Fprojects");
  await page.getByRole("button", { name: "Language" }).click();
  await page.getByRole("menuitemradio", { name: "简体中文" }).click();
  await expect(page).toHaveURL(/\/zh\/sign-in\?callbackUrl=%2Fprojects$/);
  await expect(page.getByRole("button", { name: "登录", exact: true })).toBeVisible();
});

test("signed-out visits to Chinese app pages go to the Chinese sign-in", async ({ page }) => {
  await page.goto("/zh/projects");
  await expect(page).toHaveURL(/\/zh\/sign-in\?callbackUrl=%2Fprojects$/);
});

test("a Chinese account gets Chinese emails and server messages", async ({ page }) => {
  const email = uniqueEmail("zh");
  await signUpInChinese(page, "李雷", email, `测试公司 ${Date.now()}`);

  // Welcome email in the saved language.
  await latestEmailLink(email, `欢迎使用 ${site.name}`);

  // Validation messages come from the "validation" messages.
  const openNewProject = async (tab: Page) => {
    await tab.goto("/zh/projects");
    await tab.getByRole("button", { name: "新建项目" }).click();
    return tab.getByRole("dialog");
  };
  let dialog = await openNewProject(page);
  await dialog.getByRole("button", { name: "创建项目" }).click();
  await expect(dialog.getByText("请输入名称")).toBeVisible();

  // A Server Action's error, translated on the server: the Free plan's project limit, reached by
  // a second tab while the form was open.
  for (const name of ["一", "二"]) {
    await dialog.getByLabel("项目名称").fill(name);
    await dialog.getByRole("button", { name: "创建项目" }).click();
    await expect(page.getByRole("list", { name: "项目" })).toContainText(name);
    if (name === "一") dialog = await openNewProject(page);
  }
  const other = await page.context().newPage();
  const otherDialog = await openNewProject(other);
  dialog = await openNewProject(page);
  await dialog.getByLabel("项目名称").fill("三");
  await dialog.getByRole("button", { name: "创建项目" }).click();
  await expect(page.getByRole("list", { name: "项目" })).toContainText("三");
  await otherDialog.getByLabel("项目名称").fill("四");
  await otherDialog.getByRole("button", { name: "创建项目" }).click();
  await expect(formError(other)).toContainText("免费版套餐最多可创建 3 个项目");
  await other.close();

  // An organization error from Better Auth, in the inviter's language: the member limit. Free
  // allows three seats, counting the owner and pending invitations.
  await page.goto("/zh/settings/members");
  await page.getByRole("button", { name: "邀请", exact: true }).click();
  const invite = page.getByRole("dialog");
  for (const invitee of [uniqueEmail("zh-a"), uniqueEmail("zh-b")]) {
    await invite.getByLabel("电子邮件").fill(invitee);
    await invite.getByRole("button", { name: "发送邀请" }).click();
    await invite.getByRole("button", { name: "确认发送" }).click();
    await expect(toastWith(page, `已向 ${invitee} 发送邀请`)).toBeVisible();
    // Invitations go out in the inviter's language.
    await latestEmailLink(invitee, /^李雷 邀请你加入 测试公司/);
  }
  await invite.getByLabel("电子邮件").fill(uniqueEmail("zh-c"));
  await invite.getByRole("button", { name: "发送邀请" }).click();
  await invite.getByRole("button", { name: "确认发送" }).click();
  await expect(formError(page)).toContainText("免费版套餐最多允许 3 名成员");
});

test("the language picked while signed in is saved for emails", async ({ page, browser }) => {
  const user = { name: "Lin Switch", email: uniqueEmail("switch") };
  await signUpWithOrganization(page, user, "Switch Co");

  const saved = page.waitForResponse(
    (response) => response.url().includes("/api/auth/update-user") && response.ok(),
  );
  await page.getByRole("button", { name: "Language" }).click();
  await page.getByRole("menuitemradio", { name: "简体中文" }).click();
  await expect(page).toHaveURL(/\/zh\/dashboard$/);
  await saved;

  // Someone asking from an English browser still triggers the email in the saved language.
  const other = await newPerson(browser);
  await other.goto("/forgot-password");
  await other.getByLabel("Email").fill(user.email);
  await other.getByRole("button", { name: "Send reset link" }).click();
  await expect(formMessage(other)).toContainText("If an account exists");
  const link = await latestEmailLink(user.email, /^重置你的密码$/);
  expect(link).toContain("/reset-password");
});
