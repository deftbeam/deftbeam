import type { Browser, Page } from "@playwright/test";
import postgres from "postgres";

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

/**
 * Gives the organization's owner `count` unread notifications straight in the database, one a
 * minute: "Person 01 joined ..." is the newest. The last one is a removed member's, and one more is
 * of a type the app no longer has.
 */
async function addNotifications(email: string, organization: string, count: number) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [owner] = await sql<{ userId: string; organizationId: string }[]>`
      select member.user_id as "userId", organization.id as "organizationId"
      from member join organization on organization.id = member.organization_id
      join "user" on "user".id = member.user_id
      where "user".email = ${email} and organization.name = ${organization}`;
    const start = Date.now();
    for (let index = 1; index <= count + 1; index++) {
      const type =
        index > count ? "retired" : index === count ? "memberRemoved" : "invitationAccepted";
      const data = { name: `Person ${String(index).padStart(2, "0")}`, organization };
      await sql`
        insert into notification (id, user_id, organization_id, type, data, created_at)
        values (${`test_${crypto.randomUUID()}`}, ${owner!.userId}, ${owner!.organizationId},
          ${type}, ${sql.json(data)}, ${new Date(start - index * 60_000)})`;
    }
  } finally {
    await sql.end();
  }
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
    .getByRole("link", { name: new RegExp(`Unread: Ivan Invitee joined ${organization}`) })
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
  await expect(page.getByRole("table", { name: "Members" })).toContainText(invitee.email);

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
  const markAll = page.getByRole("button", { name: "Mark all as read" });
  // A dropped connection says so, and it works once it's back.
  await page.route("**/api/notifications/read", (route) => route.abort("internetdisconnected"));
  await markAll.click();
  await expect(toastWith(page, "Couldn't reach the server")).toBeVisible();
  await page.unroute("**/api/notifications/read");
  await markAll.click();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
});

test("notifications past the bell's newest 20 are on their own page", async ({ page }) => {
  const organization = `Busy Co ${Date.now()}`;
  const owner: TestUser = { name: "Bea Busy", email: uniqueEmail("busy-owner") };
  await signUpWithOrganization(page, owner, organization);
  await addNotifications(owner.email, organization, 30);

  // The bell lists the newest 20; the count has them all, but not the type that no longer exists.
  await expectUnread(page, 30);
  await bell(page).click();
  const popup = page.getByRole("dialog", { name: "Notifications" });
  await expect(popup.getByRole("listitem")).toHaveCount(20);
  await expect(popup.getByRole("link", { name: "Notification settings" })).toBeInViewport();

  // Opening one marks it read; "Unread" then fills up from the older ones.
  await popup.getByRole("link", { name: /Person 01 joined/ }).click();
  await expect(page).toHaveURL(/\/settings\/members$/);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 29 unread");
  await expect(popup).toBeHidden();
  await bell(page).click();
  await popup.getByRole("radio", { name: "Unread" }).check();
  await expect(popup.getByRole("link", { name: /Person 21 joined/ })).toBeVisible();
  await expect(popup.getByRole("listitem")).toHaveCount(20);
  await expect(popup.getByRole("link", { name: /Person 01 joined/ })).toHaveCount(0);

  // The page has the rest, with the filters in its address.
  await popup.getByRole("link", { name: "View all" }).click();
  await expect(page).toHaveURL(/\/notifications\?status=unread$/);
  const list = page.getByRole("list", { name: "Notifications" }).filter({ visible: true });
  await expect(list.getByRole("listitem")).toHaveCount(25);
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/status=unread&page=2/);
  await expect(list.getByRole("listitem")).toHaveCount(4);
  await expect(list.getByRole("link", { name: /Person 30 was removed/ })).toBeVisible();

  await page.getByLabel("Type", { exact: true }).selectOption("memberRemoved");
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  await expect(page).toHaveURL(/status=unread&type=memberRemoved/);
  await expect(list.getByRole("listitem")).toHaveCount(1);

  // Coming back to the page, the one that was opened shows as read.
  await list.getByRole("link", { name: /^Unread: Person 30/ }).click();
  await expect(page).toHaveURL(/\/settings\/members$/);
  await page.goBack();
  await expect(list.getByRole("link", { name: /^Person 30/ })).toBeVisible();

  // Also when it was opened in the bell above the page, or all were marked read on another page.
  await page.goto("/notifications");
  await bell(page).click();
  await popup.getByRole("link", { name: /^Unread: Person 02/ }).click();
  await expect(page).toHaveURL(/\/settings\/members$/);
  await page.goBack();
  await expect(list.getByRole("link", { name: /^Person 02/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /^Unread: Person 03/ })).toBeVisible();
  await list.getByRole("link", { name: /^Unread: Person 03/ }).click();
  await expect(page).toHaveURL(/\/settings\/members$/);
  await bell(page).click();
  await popup.getByRole("button", { name: "Mark all as read" }).click();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await page.keyboard.press("Escape");
  await expect(popup).toBeHidden();
  await page.goBack();
  await expect(list.getByRole("link", { name: /^Person 04/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /^Unread/ })).toHaveCount(0);
  await addNotifications(owner.email, organization, 30);

  // Marking all read updates the page and the bell above it.
  await page.goto("/notifications?status=unread");
  await expect(list.getByRole("listitem")).toHaveCount(25);
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByText("You're all caught up.")).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName("Notifications");

  // The next one is unread, also when the database's clock is behind the server's: this one is
  // dated a minute ago, before everything was marked. Opening the bell loads it.
  await addNotifications(owner.email, organization, 1);
  await bell(page).click();
  await expect(popup.getByRole("link", { name: /^Unread: Person 01 was removed/ })).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");

  // An address edited by hand falls back to the whole list.
  await page.goto("/notifications?status=nope&type=retired&page=-1");
  await expect(list.getByRole("listitem")).toHaveCount(25);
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
  // Saving again without a reload sends what the boxes show, not what they first were.
  const savedAgain = page.waitForResponse(
    (response) => response.ok() && "next-action" in response.request().headers(),
  );
  await page.getByRole("button", { name: "Save preferences" }).click();
  await savedAgain;
  await page.reload();
  await expect(emailCheckbox(page)).not.toBeChecked();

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

test("Notification settings opens its section every time, from the bell and as an address", async ({
  page,
}) => {
  await signUpWithOrganization(
    page,
    { name: "Sana Section", email: uniqueEmail("section") },
    `Section Co ${Date.now()}`,
  );
  const section = page.locator("#notifications").filter({ visible: true });
  const top = () => section.evaluate((element) => element.getBoundingClientRect().top);
  // From the second visit on, the page used to stay at the top (bug list 2026-12-27).
  for (let visit = 1; visit <= 3; visit++) {
    await bell(page).click();
    await page.getByRole("link", { name: "Notification settings" }).click();
    await expect(page).toHaveURL(/\/account#notifications$/);
    await expect(section).toBeVisible();
    await expect.poll(top, { message: `visit ${visit}` }).toBeLessThan(100);
    if (visit < 3) {
      await page.getByRole("link", { name: "Back to the app" }).filter({ visible: true }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
    }
  }

  // Opened directly, as from a bookmark: only a production build stayed at the top here.
  await page.goto("/dashboard");
  await page.goto("/account#notifications");
  await expect.poll(top, { message: "the address" }).toBeLessThan(100);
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
  await stranger.goto("/notifications");
  await expect(stranger.getByText("No notifications yet.")).toBeVisible();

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
