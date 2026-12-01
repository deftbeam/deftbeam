import {
  createOrganization,
  expect,
  formError,
  newPerson,
  signUpAndVerify,
  signUpWithOrganization,
  test,
  toastWith,
} from "./support/fixtures";
import { latestEmail, latestEmailLink, uniqueEmail } from "./support/outbox";
import { acceptAsNewUser, invite } from "./support/team";

test("a new user creates an organization and becomes its owner", async ({ page }) => {
  await signUpAndVerify(page, { name: "Olive Owner", email: uniqueEmail("owner") });
  await createOrganization(page, "Acme Rockets");
  await expect(page.getByText("Your role: Owner")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(
    /Acme Rockets/,
  );
});

test("invite a teammate, who signs up from the email and joins", async ({ page, browser }) => {
  const organization = `Invite Co ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("owner") },
    organization,
  );

  const invitee = { name: "Ivy Invitee", email: uniqueEmail("invitee") };
  await invite(page, invitee.email);
  const pending = page.getByRole("list", { name: "Pending invitations" });
  await expect(pending).toContainText(invitee.email);

  const inviteePage = await newPerson(browser);
  await acceptAsNewUser(inviteePage, invitee, organization);
  await expect(inviteePage.getByText(organization, { exact: true }).first()).toBeVisible();
  await expect(inviteePage.getByText("Your role: Member")).toBeVisible();

  // Members can see the team but not manage it.
  await inviteePage.goto("/settings/members");
  await expect(inviteePage.getByRole("button", { name: "Invite", exact: true })).toHaveCount(0);
  await expect(inviteePage.getByRole("list", { name: "Members" })).toContainText("Olive Owner");

  // ...and the server refuses even when the UI is bypassed.
  const status = await inviteePage.evaluate(async () => {
    const response = await fetch("/api/auth/organization/invite-member", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "sneaky@example.com", role: "admin" }),
    });
    return response.status;
  });
  expect(status).toBe(403);

  // The owner sees the new member, promotes them, then removes them.
  await page.reload();
  const members = page.getByRole("list", { name: "Members" });
  await expect(members).toContainText(invitee.email);
  await expect(pending).toHaveCount(0);

  // Picking a role asks first, naming both roles; cancelling changes nothing.
  const roleSelect = page.getByLabel(`Role for ${invitee.name}`);
  await roleSelect.selectOption({ label: "Admin" });
  const confirmRole = page.getByRole("alertdialog");
  await expect(confirmRole).toContainText(`Change ${invitee.name}'s role?`);
  await expect(confirmRole).toContainText("From Member to Admin.");
  await confirmRole.getByRole("button", { name: "Cancel" }).click();
  await expect(roleSelect).toHaveValue("member");

  const roleSaved = page.waitForResponse(/\/api\/auth\/organization\/update-member-role/);
  await roleSelect.selectOption({ label: "Admin" });
  await confirmRole.getByRole("button", { name: "Change role" }).click();
  expect((await roleSaved).ok()).toBe(true);
  await page.reload();
  await expect(roleSelect).toHaveValue("admin");

  await members.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove member" }).click();
  await expect(members).not.toContainText(invitee.email);

  // The removed member is sent to pick or create an organization.
  await inviteePage.goto("/dashboard");
  await expect(inviteePage).toHaveURL(/\/organizations\/new$/);
});

test("an invitation can't be accepted by a different account", async ({ page, browser }) => {
  const organization = `Private Co ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("owner") },
    organization,
  );
  const invitedEmail = uniqueEmail("intended");
  await invite(page, invitedEmail);
  const inviteLink = await latestEmailLink(invitedEmail, /invited you to/);

  const stranger = await newPerson(browser);
  await signUpAndVerify(stranger, { name: "Stranger", email: uniqueEmail("stranger") });
  await stranger.goto(inviteLink);
  await expect(formError(stranger)).toContainText("sent to a different email address");
  await expect(stranger.getByRole("button", { name: "Accept" })).toHaveCount(0);
});

test("switch between organizations", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Sam Switcher", email: uniqueEmail("switch") },
    "First Org",
  );

  await page.getByRole("button", { name: "Switch organization" }).click();
  await page.getByRole("menuitem", { name: "Create organization" }).click();
  await expect(page).toHaveURL(/\/organizations\/new$/);
  await createOrganization(page, "Second Org");
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(/Second Org/);

  await page.getByRole("button", { name: "Switch organization" }).click();
  await page.getByRole("menuitem", { name: "First Org" }).click();
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(/First Org/);
  // The dashboard's data follows the switch too, not just the menu label.
  await expect(page.getByRole("main").locator("p", { hasText: /^First Org$/ })).toBeVisible();
});

test("rename, then delete an organization: scheduled, then canceled", async ({ page }) => {
  const owner = { name: "Dee Leter", email: uniqueEmail("delete") };
  await signUpWithOrganization(page, owner, "Old Name");

  await page.goto("/settings/organization");
  await page.getByLabel("Organization name").fill("New Name");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(toastWith(page, "Organization renamed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(/New Name/);

  await page.getByRole("button", { name: "Delete organization" }).click();
  const confirm = page.getByRole("button", { name: "Delete in 30 days" });
  await expect(confirm).toBeDisabled();
  await page.getByLabel("Type New Name to confirm").fill("New Name");
  await confirm.click();

  // Scheduled, not gone: every page says when, and the owner can cancel it in settings.
  const banner = page.getByRole("region", { name: "Scheduled deletion" });
  await expect(banner).toContainText("New Name will be deleted on");
  await expect(page.getByText("Deletion scheduled")).toBeVisible();
  await page.goto("/dashboard");
  await expect(banner).toBeVisible();
  const email = await latestEmail(owner.email, /^New Name will be deleted on/);
  expect(email.text).toContain("Settings > Organization");

  await page.goto("/settings/organization");
  await page.getByRole("button", { name: "Cancel deletion" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel deletion" }).click();
  await expect(page.getByRole("button", { name: "Delete organization" })).toBeVisible();
  await expect(banner).toHaveCount(0);

  // Better Auth's own immediate delete is refused, so the 30 days can't be skipped. (Better Auth
  // clears the session's active organization first; the organization itself stays.)
  const direct = await page.evaluate(async () => {
    const organizations = await fetch("/api/auth/organization/list").then((r) => r.json());
    const response = await fetch("/api/auth/organization/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ organizationId: organizations[0].id }),
    });
    return response.status;
  });
  expect(direct).toBe(400);
  await page.goto("/organizations/new");
  await expect(page.getByRole("button", { name: "New Name" })).toBeVisible();
});
