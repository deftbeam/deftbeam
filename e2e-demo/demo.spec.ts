import type { Page } from "@playwright/test";

import { expect, formError, newPerson, test, toastWith } from "../e2e/support/fixtures";
import { openInvite } from "../e2e/support/team";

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
  await expect(page.getByRole("table", { name: "Members" })).toContainText("Maya Chen");
  await page.getByRole("link", { name: "Pending invitations 1" }).click();
  await expect(page.getByRole("list", { name: "Pending invitations" })).toContainText("diego");

  await page.goto("/settings/billing");
  await expect(page.getByTestId("payment-mode")).toBeVisible();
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

test("an invitation lands in the inbox and is accepted as the invitee", async ({ page }) => {
  await startDemo(page);
  await expect(page).toHaveURL(/\/dashboard$/);

  // The Free plan's 3 seats are taken (owner, teammate, a pending invitation): free one.
  await page.goto("/settings/members?tab=invitations");
  await page.getByRole("button", { name: /^Cancel invitation for diego/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke invitation" }).click();
  await expect(page.getByRole("button", { name: /^Cancel invitation for diego/ })).toHaveCount(0);

  const invitee = `sam.lee+${Date.now()}@example.com`;
  const dialog = await openInvite(page);
  // Only made-up addresses: a real one would be kept in the sandbox (bug list 2026-12-05).
  await dialog.getByLabel("Email").fill("someone@gmail.com");
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await dialog.getByRole("button", { name: "Yes, send it" }).click();
  await expect(dialog).toContainText("use a made-up address ending in @example.com");
  await dialog.getByLabel("Email").fill(invitee);
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await dialog.getByRole("button", { name: "Yes, send it" }).click();
  await expect(toastWith(page, `Invitation sent to ${invitee}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // Kept instead of sent, after the response: open the inbox until it's there.
  await expect(
    page.getByRole("region", { name: "Live demo" }).getByRole("link", { name: "Inbox" }),
  ).toHaveAttribute("href", "/inbox");
  await expect(async () => {
    await page.goto("/inbox");
    // The page streams in first (slowly under parallel tests); then the email is there or not.
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Emails" })).toContainText(
      "invited you to Acme Robotics",
      { timeout: 1_000 },
    );
  }).toPass({ timeout: 30_000 });
  await page
    .getByRole("list", { name: "Emails" })
    .getByRole("link", { name: /invited you to Acme Robotics/ })
    .click();

  // The email's link opened in a new tab is the whole app, not a page stuck in the email's
  // sandbox with its scripts blocked (an unstyled page, bug list 2026-12-05). Chrome opens a
  // middle or Ctrl-click's tab that way; in Playwright's Chromium only a link that opens a new tab
  // itself does, so the link gets a target.
  const email = page.frameLocator('iframe[title*="invited you to Acme Robotics"]');
  const accept = email.getByRole("link", { name: "Accept invitation" });
  await accept.evaluate((anchor) => anchor.setAttribute("target", "_blank"));
  const [tab] = await Promise.all([page.context().waitForEvent("page"), accept.click()]);
  await expect(tab).toHaveURL(/\/accept-invitation\//);
  await expect(tab.getByRole("region", { name: "Live demo" })).toBeVisible();
  // Next.js's client runtime started: the tab runs scripts.
  expect(await tab.evaluate(() => "next" in window)).toBe(true);
  await tab.close();

  await page.getByRole("button", { name: `Open as ${invitee}` }).click();
  await expect(page).toHaveURL(/\/accept-invitation\//);
  await expect(page.getByRole("region", { name: "Live demo" })).toContainText(
    "You're viewing the demo as Sam Lee.",
  );
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Welcome, Sam Lee" })).toBeVisible();

  // As a member: the members page has no Invite button.
  await page.goto("/settings/members");
  await expect(page.getByRole("table", { name: "Members" })).toContainText("Sam Lee");
  await expect(page.getByRole("button", { name: "Invite", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Back to Alex Morgan" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Alex Morgan" })).toBeVisible();
});

/** Frees a seat (a new sandbox's are all taken), invites `address`, and waits for the email. */
async function inviteIntoInbox(page: Page, address: string) {
  await page.goto("/settings/members?tab=invitations");
  await page.getByRole("button", { name: /^Cancel invitation for diego/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke invitation" }).click();
  await expect(page.getByRole("button", { name: /^Cancel invitation for diego/ })).toHaveCount(0);
  const dialog = await openInvite(page);
  await dialog.getByLabel("Email").fill(address);
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await dialog.getByRole("button", { name: "Yes, send it" }).click();
  await expect(toastWith(page, `Invitation sent to ${address}`)).toBeVisible();
  await expect(async () => {
    await page.goto("/inbox");
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Emails" })).toContainText(
      "invited you to Acme Robotics",
      { timeout: 1_000 },
    );
  }).toPass({ timeout: 30_000 });
}

test("an invitation stays in its sandbox, even to an address another one uses", async ({
  page,
  browser,
}) => {
  // Every sandbox invites made-up addresses on one domain, so two can pick the same one. This
  // sandbox opens it first: one of its accounts has the address.
  const shared = `pat.kim+${Date.now()}@example.com`;
  await startDemo(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await inviteIntoInbox(page, shared);
  await page.getByRole("button", { name: `Open as ${shared}` }).click();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // Another visitor's invitation to that address lands in their own inbox.
  const other = await newPerson(browser);
  await startDemo(other);
  await expect(other).toHaveURL(/\/dashboard$/);
  await inviteIntoInbox(other, shared);
  await other
    .getByRole("list", { name: "Emails" })
    .getByRole("link", { name: /invited you to Acme Robotics/ })
    .click();
  const href = await other
    .frameLocator('iframe[title*="invited you to Acme Robotics"]')
    .getByRole("link", { name: "Accept invitation" })
    .getAttribute("href");
  await other.context().close();

  // Not in the first sandbox's inbox, which has only its own invitation...
  await page.goto("/inbox");
  await expect(
    page.getByRole("list", { name: "Emails" }).getByRole("link", { name: /invited you to/ }),
  ).toHaveCount(1);
  // ...and its link gets the first sandbox nowhere: neither accepted nor declined from there.
  await page.goto(new URL(href!).pathname);
  for (const button of ["Accept", "Decline"]) {
    await page.getByRole("button", { name: button }).click();
    await expect(formError(page)).toContainText("belongs to another visitor's demo");
  }
});

test("the owner views the app as their admin, then comes back", async ({ page }) => {
  await startDemo(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  const banner = page.getByRole("region", { name: "Live demo" });

  await banner.getByRole("button", { name: "View as" }).click();
  await page.getByRole("menuitem", { name: /Maya Chen/ }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Maya Chen" })).toBeVisible();
  await expect(banner).toContainText("You're viewing the demo as Maya Chen, Admin.");

  await banner.getByRole("button", { name: "Back to Alex Morgan" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Alex Morgan" })).toBeVisible();
  await expect(banner).toContainText("You're exploring a private demo");
});

test("a signed-out visitor at /inbox is offered a sandbox", async ({ page }) => {
  await page.goto("/inbox");
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Finbox$/);
  await expect(page.getByRole("heading", { name: "This is a live demo" })).toBeVisible();
});

test("every email can be previewed", async ({ page }) => {
  await page.goto("/demo/emails");
  await expect(page.locator("iframe")).toHaveCount(8);
  await expect(
    page.getByRole("heading", { name: "Maya Chen invited you to Acme Robotics" }),
  ).toBeVisible();
});

test("one visitor can start only a few sandboxes an hour", async ({ page }) => {
  await startDemo(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  // Starting again from a live sandbox goes back to it: no new one, so none of the five is used.
  await startDemo(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  // Without its session (another browser on the same address), each start makes a new sandbox.
  for (let started = 1; started < 5; started++) {
    await page.context().clearCookies();
    await startDemo(page);
    await expect(page).toHaveURL(/\/dashboard$/);
  }
  await page.context().clearCookies();
  await startDemo(page);
  await expect(formError(page)).toContainText("several demos in the last hour");
});

// A sandbox's accounts have a password nobody knows, so asking for it would be a dead end.
test("deleting a sandbox account doesn't ask for a password", async ({ page }) => {
  await startDemo(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/account");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByLabel("Type delete my account to confirm")).toBeVisible();
  await expect(dialog.getByLabel("Password", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Type delete my account to confirm").fill("delete my account");
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  // The next check answers: they own the sandbox's organization.
  await expect(dialog).toContainText("You're the only owner of");
});
