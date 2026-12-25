import type { Browser, Page } from "@playwright/test";

import {
  createOrganization,
  expect,
  formMessage,
  newPerson,
  PASSWORD,
  signOut,
  signUpWithOrganization,
  test,
  toastWith,
  type TestUser,
} from "./support/fixtures";
import { hasEmail, latestEmail, latestEmailLink, uniqueEmail } from "./support/outbox";
import { acceptAsNewUser, invite } from "./support/team";

const bell = (page: Page) => page.getByRole("button", { name: /^Notifications/ });
const emailCheckbox = (page: Page) =>
  page.getByRole("checkbox", { name: "Someone joins an organization: By email" });

/** An owner with an organization, and an invitee who has just joined it. */
async function ownerWithNewMember(page: Page, browser: Browser, prefix: string) {
  const organization = `${prefix} Co ${Date.now()}`;
  const owner: TestUser = { name: "Olive Owner", email: uniqueEmail(`${prefix}-owner`) };
  const invitee: TestUser = { name: "Ivan Invitee", email: uniqueEmail(`${prefix}-invitee`) };
  await signUpWithOrganization(page, owner, organization);
  await invite(page, invitee.email);
  await acceptAsNewUser(await newPerson(browser), invitee, organization);
  return { organization, owner, invitee };
}

/** Reloads until the bell shows `count` unread: notifications are created after the response. */
async function expectUnread(page: Page, count: number) {
  await expect(async () => {
    await page.goto("/dashboard");
    await expect(bell(page)).toHaveAccessibleName(`Notifications, ${count} unread`, {
      timeout: 2_000,
    });
  }).toPass({ timeout: 15_000 });
}

test("someone joining notifies the owner in the app and by email", async ({ page, browser }) => {
  const { organization, owner } = await ownerWithNewMember(page, browser, "joined");

  await expectUnread(page, 1);
  await bell(page).click();
  await page
    .getByRole("menuitem", { name: new RegExp(`Ivan Invitee joined ${organization}`) })
    .click();
  await expect(page).toHaveURL(/\/settings\/members$/);
  await expect(bell(page)).toHaveAccessibleName("Notifications");

  // The email's link names its organization, and goes straight on when that's the active one.
  const link = await latestEmailLink(owner.email, /Ivan Invitee joined/);
  expect(link).toMatch(/\/organizations\/[^/]+\/open\?to=%2Fsettings%2Fmembers$/);
  await page.goto(link);
  await expect(page).toHaveURL(/\/settings\/members$/);
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(organization);
});

test("an email about another organization asks before switching to it", async ({
  page,
  browser,
}) => {
  const { organization, owner, invitee } = await ownerWithNewMember(page, browser, "elsewhere");
  const link = await latestEmailLink(owner.email, /Ivan Invitee joined/);
  const switcher = page.getByRole("button", { name: "Switch organization" });
  const heading = page.getByRole("heading", { name: `This page is in ${organization}` });
  await page.goto("/organizations/new");
  await createOrganization(page, "Side Project");

  // Opening the link switches nothing by itself.
  await page.goto(link);
  await expect(heading).toBeVisible();
  await expect(page.getByText("You're working in Side Project right now.")).toBeVisible();
  await page.goto("/dashboard");
  await expect(switcher).toHaveText("Side Project");

  // Choosing it does, and Back skips the question, which would only lead onward again.
  await page.goto(link);
  await page.getByRole("button", { name: organization }).click();
  await expect(page).toHaveURL(/\/settings\/members$/);
  await expect(switcher).toHaveText(organization);
  await page.goBack();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Signed out first, the link survives signing in, which starts in the newest organization.
  await signOut(page);
  await page.goto(link);
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=/);
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(heading).toBeVisible();
  await page.getByRole("button", { name: organization }).click();
  await expect(page).toHaveURL(/\/settings\/members$/);
  await expect(switcher).toHaveText(organization);
  await expect(page.getByRole("list", { name: "Members" })).toContainText(invitee.email);

  // A page outside the app is never opened.
  const outside = new URL(link);
  outside.searchParams.set("to", "https://example.com/");
  await page.goto(outside.toString());
  await expect(page).toHaveURL(/\/dashboard$/);

  // A session that ended keeps the link too, though its cookie is still there.
  const cookies = await page.context().cookies();
  const session = cookies.find((cookie) => cookie.name.endsWith("session_token"))!;
  await page.context().addCookies([{ ...session, value: "ended.session" }]);
  await page.goto(link);
  await expect(page).toHaveURL(/\/sign-in\?session=ended&callbackUrl=%2Forganizations%2F/);
  await page.context().addCookies([session]);

  // In Chinese, and to a path a header can't hold as it is. Last: the browser stays in Chinese.
  const translated = new URL(link);
  translated.pathname = `/zh${translated.pathname}`;
  translated.searchParams.set("to", "/projects?q=项目");
  await page.goto(translated.toString());
  await expect(page).toHaveURL((url) => url.pathname === "/zh/projects");
  expect(new URL(page.url()).searchParams.get("q")).toBe("项目");

  // Someone who isn't in the organization learns nothing about it.
  const stranger = await newPerson(browser);
  await signUpWithOrganization(
    stranger,
    { name: "Sam Stranger", email: uniqueEmail("elsewhere-stranger") },
    `Away ${Date.now()}`,
  );
  await stranger.goto(link);
  await expect(formMessage(stranger)).toContainText("an organization you're not in");
  await expect(stranger.getByText(organization)).toHaveCount(0);
});

test("mark all as read clears the count", async ({ page, browser }) => {
  await ownerWithNewMember(page, browser, "markall");
  await expectUnread(page, 1);
  await bell(page).click();
  const markAll = page.getByRole("menuitem", { name: "Mark all as read" });
  // A dropped connection says so, and it works once it's back.
  await page.route("**/api/notifications/read", (route) => route.abort("internetdisconnected"));
  await markAll.click();
  await expect(toastWith(page, "Couldn't reach the server")).toBeVisible();
  await page.unroute("**/api/notifications/read");
  await markAll.click();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
});

test("turning a type's email off keeps the notification but sends no email", async ({
  page,
  browser,
}) => {
  const organization = `Quiet Co ${Date.now()}`;
  const owner: TestUser = { name: "Quinn Quiet", email: uniqueEmail("quiet-owner") };
  const invitee: TestUser = { name: "Ivan Invitee", email: uniqueEmail("quiet-invitee") };
  await signUpWithOrganization(page, owner, organization);

  await page.goto("/account");
  await expect(emailCheckbox(page)).toBeChecked();
  await emailCheckbox(page).uncheck();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(toastWith(page, "Preferences saved.")).toBeVisible();

  await invite(page, invitee.email);
  await acceptAsNewUser(await newPerson(browser), invitee, organization);
  await expectUnread(page, 1);
  // The email would go out in the same step that created the notification, so it's had time.
  await page.waitForTimeout(1_000);
  expect(await hasEmail(owner.email, /Ivan Invitee joined/)).toBe(false);
});

test("unsubscribe links work signed out, from the page and with one click", async ({
  page,
  browser,
  request,
}) => {
  const { owner } = await ownerWithNewMember(page, browser, "unsub");
  const email = await latestEmail(owner.email, /Ivan Invitee joined/);
  expect(email.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");

  // The link in the email opens a page that asks first, and needs no session.
  const link = email.links.find((url) => url.includes("/unsubscribe?token="));
  expect(link).toBeTruthy();
  const stranger = await newPerson(browser);
  await stranger.goto(link!);
  await expect(
    stranger.getByText("Stop emails when: Someone joins an organization?"),
  ).toBeVisible();
  await stranger.getByRole("button", { name: "Unsubscribe" }).click();
  await expect(formMessage(stranger)).toContainText("You won't get these emails anymore");

  await page.goto("/account");
  await expect(emailCheckbox(page)).not.toBeChecked();
  await emailCheckbox(page).check();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(toastWith(page, "Preferences saved.")).toBeVisible();

  // What a mail provider's own "Unsubscribe" button does (RFC 8058): a POST without cookies.
  const oneClick = email.headers!["List-Unsubscribe"]!.slice(1, -1);
  const response = await request.post(oneClick, {
    form: { "List-Unsubscribe": "One-Click" },
  });
  expect(response.status()).toBe(200);
  await page.reload();
  await expect(emailCheckbox(page)).not.toBeChecked();

  expect((await request.post(`${oneClick}x`)).status()).toBe(400);
});

test("another organization's notification is not found", async ({ page, browser }) => {
  await ownerWithNewMember(page, browser, "tenant");
  await expectUnread(page, 1);
  const { items } = await (await page.request.get("/api/notifications")).json();
  const id: string = items[0].id;

  const stranger = await newPerson(browser);
  await signUpWithOrganization(
    stranger,
    { name: "Sam Stranger", email: uniqueEmail("tenant-stranger") },
    `Elsewhere ${Date.now()}`,
  );
  const listed = await (await stranger.request.get("/api/notifications")).json();
  expect(listed.items).toEqual([]);
  const marked = await stranger.request.post("/api/notifications/read", { data: { id } });
  expect(marked.status()).toBe(404);

  // Still unread for its owner.
  await expectUnread(page, 1);
});

test("the notification API needs a session and a same-site origin", async ({ request, page }) => {
  expect((await request.get("/api/notifications")).status()).toBe(401);

  await signUpWithOrganization(
    page,
    { name: "Ora Origin", email: uniqueEmail("origin") },
    `Origin Co ${Date.now()}`,
  );
  const forged = await page.request.post("/api/notifications/read", {
    data: { all: true },
    headers: { Origin: "https://evil.example" },
  });
  expect(forged.status()).toBe(403);
  const own = await page.request.post("/api/notifications/read", { data: { all: true } });
  expect(own.status()).toBe(200);
});
