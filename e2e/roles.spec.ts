import type { Browser, Page } from "@playwright/test";

import { currentPlan, planCard, subscribe, usage } from "./support/billing";
import {
  expect,
  formError,
  newPerson,
  PASSWORD,
  signUpWithOrganization,
  submitSignUp,
  test,
} from "./support/fixtures";
import { latestEmailLink, uniqueEmail } from "./support/outbox";
import { acceptAsNewUser, invite, openInvite } from "./support/team";

// The narrower roles (src/lib/auth/permissions.ts): billing managers pay and do nothing else,
// viewers see and change nothing, and take no seat. Admins see the plan but don't buy, unless an
// owner lets them.

const BILLING_MANAGERS_ONLY = "Only owners and billing managers can change the plan.";

async function newTeam(page: Page, prefix: string) {
  const organization = `${prefix} ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("owner") },
    organization,
  );
  return organization;
}

test("a billing manager buys the plan and manages nothing else", async ({ page, browser }) => {
  const organization = await newTeam(page, "Billing Role Co");
  const manager = { name: "Bill Manager", email: uniqueEmail("billing") };
  await invite(page, manager.email, "Billing manager");

  const managerPage = await newPerson(browser);
  await acceptAsNewUser(managerPage, manager, organization);
  await expect(managerPage.getByText("Your role: Billing manager")).toBeVisible();

  // No team management, and no projects of their own.
  await managerPage.goto("/settings/members");
  await expect(managerPage.getByRole("button", { name: "Invite", exact: true })).toHaveCount(0);
  await managerPage.goto("/projects");
  await expect(managerPage.getByRole("button", { name: "New project" })).toHaveCount(0);

  await subscribe(managerPage, "Pro");
  await expect(currentPlan(managerPage)).toContainText("Pro");
});

test("admins see the plan without buying, until an owner lets them manage billing", async ({
  page,
  browser,
}) => {
  const organization = await newTeam(page, "Admin Billing Co");
  const admin = { name: "Ada Admin", email: uniqueEmail("admin") };
  await invite(page, admin.email, "Admin");
  const adminPage = await newPerson(browser);
  await acceptAsNewUser(adminPage, admin, organization);

  await adminPage.goto("/settings/billing");
  await expect(currentPlan(adminPage)).toContainText(BILLING_MANAGERS_ONLY);
  await expect(planCard(adminPage, "Pro").getByRole("button")).toHaveCount(0);
  // Nor the page that confirms a plan change: it's not there for them.
  await adminPage.goto("/settings/billing/change?plan=business&interval=monthly");
  await expect(adminPage.getByRole("heading", { name: "Page not found" })).toBeVisible();

  // The admin can't make themselves, or anyone, a billing manager: not offered, and refused.
  await adminPage.goto("/settings/members");
  const dialog = await openInvite(adminPage);
  await expect(
    dialog.getByLabel("Role", { exact: true }).getByRole("option", { name: "Billing manager" }),
  ).toHaveCount(0);
  const status = await adminPage.evaluate(async () => {
    const response = await fetch("/api/auth/organization/invite-member", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "payer@example.com", role: "billing" }),
    });
    return response.status;
  });
  expect(status).toBe(403);

  // The owner ticks "Can manage billing": the admin buys.
  await page.goto("/settings/members");
  const saved = page.waitForResponse(/\/api\/auth\/organization\/update-member-role/);
  await page.getByLabel(`Can manage billing: ${admin.name}`).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "From Admin to Admin who can manage billing.",
  );
  await page.getByRole("button", { name: "Change role" }).click();
  expect((await saved).ok()).toBe(true);
  await page.reload();
  await expect(page.getByLabel(`Can manage billing: ${admin.name}`)).toBeChecked();
  await expect(page.getByLabel(`Role for ${admin.name}`)).toHaveValue("admin");

  await subscribe(adminPage, "Pro");
});

test("an admin can't get past the role rules with an empty organization ID", async ({
  page,
  browser,
}) => {
  const organization = await newTeam(page, "Empty Id Co");
  const admin = { name: "Ari Admin", email: uniqueEmail("admin-empty") };
  await invite(page, admin.email, "Admin");
  const adminPage = await newPerson(browser);
  await acceptAsNewUser(adminPage, admin, organization);

  // Better Auth falls back to the active organization for an empty ID, so the rules must too.
  const statuses = await adminPage.evaluate(async () => {
    const post = (path: string, body: object) =>
      fetch(`/api/auth/organization/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then((response) => response.status);
    const self = (await (await fetch("/api/auth/organization/get-active-member")).json()) as {
      id: string;
    };
    return {
      invite: await post("invite-member", {
        email: "payer@example.com",
        role: "billing",
        organizationId: "",
      }),
      promote: await post("update-member-role", {
        memberId: self.id,
        role: ["admin", "billing"],
        organizationId: "",
      }),
    };
  });
  expect(statuses).toEqual({ invite: 403, promote: 403 });

  await adminPage.goto("/settings/billing");
  await expect(currentPlan(adminPage)).toContainText(BILLING_MANAGERS_ONLY);
});

test("an admin demoted or removed since can't bring anyone in with an earlier invitation", async ({
  page,
  browser,
}) => {
  const organization = await newTeam(page, "Revoked Inviter Co");
  const admin = { name: "Ada Admin", email: uniqueEmail("admin-inviter") };
  await invite(page, admin.email, "Admin");
  const adminPage = await newPerson(browser);
  await acceptAsNewUser(adminPage, admin, organization);
  const friend = { name: "Fay Friend", email: uniqueEmail("admin-friend") };
  await invite(adminPage, friend.email, "Admin");

  const asOwner = (path: string, body: object) =>
    page.evaluate(
      async ({ path, body }) => {
        const response = await fetch(`/api/auth/organization/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        return response.status;
      },
      { path, body },
    );

  // Demoted to member: the admin role they gave is no longer theirs to give.
  const adminMember = await adminPage.evaluate(async () => {
    const response = await fetch("/api/auth/organization/get-active-member");
    return ((await response.json()) as { id: string }).id;
  });
  expect(await asOwner("update-member-role", { memberId: adminMember, role: "member" })).toBe(200);

  const friendPage = await newPerson(browser);
  const link = await latestEmailLink(friend.email, new RegExp(`invited you to ${organization}`));
  const invitationId = new URL(link).pathname.split("/").pop()!;
  await friendPage.goto(link);
  await friendPage.getByRole("link", { name: "Sign up" }).click();
  await submitSignUp(friendPage, friend);
  await friendPage.goto(await latestEmailLink(friend.email, /Confirm your email/));
  await friendPage.getByRole("button", { name: "Accept" }).click();
  await expect(friendPage.getByText("This invitation is no longer valid")).toBeVisible();

  // Removed: the page already says the invitation is invalid, and accepting it directly is refused.
  expect(await asOwner("remove-member", { memberIdOrEmail: admin.email })).toBe(200);
  const accepted = await friendPage.evaluate(async (id) => {
    const response = await fetch("/api/auth/organization/accept-invitation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ invitationId: id }),
    });
    return response.status;
  }, invitationId);
  expect(accepted).toBe(403);
  await friendPage.goto("/dashboard");
  await expect(friendPage).toHaveURL(/\/organizations\/new$/);
});

/** An owner's organization, and an admin of it who has invited someone else as a member. */
async function adminWithInvitation(page: Page, browser: Browser) {
  const organization = await newTeam(page, "Departed Inviter Co");
  const admin = { name: "Ada Admin", email: uniqueEmail("departed-admin") };
  await invite(page, admin.email, "Admin");
  const adminPage = await newPerson(browser);
  await acceptAsNewUser(adminPage, admin, organization);
  const friend = { name: "Fay Friend", email: uniqueEmail("departed-friend") };
  await invite(adminPage, friend.email);
  return { organization, admin, adminPage, friend };
}

async function deleteAccount(page: Page) {
  await page.goto("/account");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByLabel("Type delete my account to confirm").fill("delete my account");
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
}

test("an invitation stays open when its sender deletes their account", async ({
  page,
  browser,
}) => {
  const { organization, adminPage, friend } = await adminWithInvitation(page, browser);
  await deleteAccount(adminPage);

  await page.goto("/settings/members?tab=invitations");
  await expect(page.getByText(friend.email)).toBeVisible();
  await acceptAsNewUser(await newPerson(browser), friend, organization);
});

test("deleting an account doesn't revive an invitation its sender lost the right to", async ({
  page,
  browser,
}) => {
  const { admin, adminPage, friend } = await adminWithInvitation(page, browser);
  await page.goto("/settings/members?tab=invitations");
  await expect(page.getByText(friend.email)).toBeVisible();
  await page.goto("/settings/members");
  // A plain member holds every right the invitation gives, but can't invite anyone.
  const saved = page.waitForResponse(/\/api\/auth\/organization\/update-member-role/);
  await page.getByLabel(`Role for ${admin.name}`).selectOption({ label: "Member" });
  await page.getByRole("button", { name: "Change role" }).click();
  expect((await saved).ok()).toBe(true);
  await deleteAccount(adminPage);

  await page.reload();
  await expect(page.getByLabel(`Role for ${admin.name}`)).toHaveCount(0);
  await expect(page.getByRole("main").getByText("Olive Owner").first()).toBeVisible();
  await page.goto("/settings/members?tab=invitations");
  await expect(page.getByText("No pending invitations.")).toBeVisible();
  await expect(page.getByText(friend.email)).toHaveCount(0);
});

test("invitations sent at once can't pass the member limit", async ({ page }) => {
  // The Free plan allows 3 members; the owner takes one, so 2 invitations fit.
  await newTeam(page, "Burst Invite Co");
  const statuses = await page.evaluate(async (stamp) => {
    const invite = (index: number) =>
      fetch("/api/auth/organization/invite-member", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: `burst-${stamp}-${index}@example.com`, role: "member" }),
      }).then((response) => response.status);
    return Promise.all([0, 1, 2, 3, 4, 5].map(invite));
  }, Date.now());
  expect(statuses.filter((status) => status === 200)).toHaveLength(2);
  // The refused ones took their invitation back.
  await page.goto("/settings/members?tab=invitations");
  await expect(page.getByText(/^burst-\d+-\d@example\.com$/)).toHaveCount(2);
});

test("a viewer takes no seat, sees everything and changes nothing", async ({ page, browser }) => {
  const organization = await newTeam(page, "Viewer Co");
  // Free allows 3 seats: the owner and two pending invitations fill them, and a viewer still
  // gets in (invite() checks it was sent).
  await invite(page, uniqueEmail("seat2"));
  await invite(page, uniqueEmail("seat3"));
  const viewer = { name: "Vic Viewer", email: uniqueEmail("viewer") };
  await invite(page, viewer.email, "Viewer");
  await page.goto("/settings/billing");
  await expect(usage(page)).toHaveText("3 of 3");

  const viewerPage = await newPerson(browser);
  await acceptAsNewUser(viewerPage, viewer, organization);
  await expect(viewerPage.getByText("Your role: Viewer")).toBeVisible();

  await viewerPage.goto("/projects");
  await expect(
    viewerPage.getByText("Your role can view projects but not create them."),
  ).toBeVisible();
  await expect(viewerPage.getByRole("button", { name: "New project" })).toHaveCount(0);
  await viewerPage.goto("/settings/billing");
  await expect(currentPlan(viewerPage)).toContainText(BILLING_MANAGERS_ONLY);

  // Making the viewer a member would take a seat the plan doesn't have.
  await page.goto("/settings/members");
  await page.getByLabel(`Role for ${viewer.name}`).selectOption({ label: "Member" });
  await page.getByRole("button", { name: "Change role" }).click();
  await expect(page.getByText("The Free plan allows 3 members")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(`Role for ${viewer.name}`)).toHaveValue("viewer");
});

test("the server refuses a project from someone made a viewer", async ({ page, browser }) => {
  const organization = await newTeam(page, "Demoted Co");
  const person = { name: "Dee Moted", email: uniqueEmail("demoted") };
  await invite(page, person.email);
  const personPage = await newPerson(browser);
  await acceptAsNewUser(personPage, person, organization);

  // The form is open when the owner makes them a viewer.
  await personPage.goto("/projects");
  await personPage.getByRole("button", { name: "New project" }).click();
  const form = personPage.getByRole("dialog");
  await form.getByLabel("Project name").fill("Too late");

  await page.goto("/settings/members");
  const saved = page.waitForResponse(/\/api\/auth\/organization\/update-member-role/);
  await page.getByLabel(`Role for ${person.name}`).selectOption({ label: "Viewer" });
  await page.getByRole("button", { name: "Change role" }).click();
  expect((await saved).ok()).toBe(true);

  await form.getByRole("button", { name: "Create project" }).click();
  await expect(formError(personPage)).toContainText("Your role can view projects but not create");
  await personPage.goto("/projects");
  await expect(personPage.getByText("Too late")).toHaveCount(0);
});
