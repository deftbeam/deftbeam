import type { Page } from "@playwright/test";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "../src/lib/db/schema";
import type { Env } from "../src/lib/env/schema";
import { removeDueOrganizations } from "../src/lib/jobs/cleanup";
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
import { hasEmail, latestEmail, latestEmailLink, uniqueEmail } from "./support/outbox";
import {
  acceptAsNewUser,
  addInvitations,
  addMembers,
  invite,
  inviteExistingMember,
  openInvite,
} from "./support/team";

test("a new user creates an organization and becomes its owner", async ({ page }) => {
  await signUpAndVerify(page, { name: "Olive Owner", email: uniqueEmail("owner") });
  await createOrganization(page, "Acme Rockets");
  await expect(page.getByText("Your role: Owner")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(
    /Acme Rockets/,
  );
});

test("the invite dialog stays open until its answer is in", async ({ page }) => {
  const owner = { name: "Una Waited", email: uniqueEmail("unwaited") };
  await signUpWithOrganization(page, owner, "Unwaited Co");
  const dialog = await openInvite(page);
  let letThrough!: () => void;
  const held = new Promise<void>((resolve) => (letThrough = resolve));
  await page.route("**/organization/invite-member", async (route) => {
    await held;
    await route.continue();
  });

  // Refused: the owner is a member already.
  await dialog.getByLabel("Email").fill(owner.email);
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await dialog.getByRole("button", { name: "Yes, send it" }).click();
  await expect(dialog.getByRole("button", { name: "Close" })).toBeDisabled();
  await page.keyboard.press("Escape");
  letThrough();
  await expect(formError(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
  const lists = page.getByRole("navigation", { name: "Members and invitations" });
  await lists.getByRole("link", { name: "Pending invitations 1" }).click();
  await expect(page).toHaveURL(/\/settings\/members\?tab=invitations$/);
  const pending = page.getByRole("list", { name: "Pending invitations" });
  await expect(pending).toContainText(invitee.email);

  const inviteePage = await newPerson(browser);
  await acceptAsNewUser(inviteePage, invitee, organization);
  await expect(inviteePage.getByText(organization, { exact: true }).first()).toBeVisible();
  await expect(inviteePage.getByText("Your role: Member")).toBeVisible();

  // Members can see the team but not manage it.
  await inviteePage.goto("/settings/members");
  await expect(inviteePage.getByRole("button", { name: "Invite", exact: true })).toHaveCount(0);
  await expect(inviteePage.getByRole("table", { name: "Members" })).toContainText("Olive Owner");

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
  await expect(page.getByText("No pending invitations.")).toBeVisible();
  await expect(pending).toHaveCount(0);
  await page.goto("/settings/members");
  const members = page.getByRole("table", { name: "Members" });
  await expect(members).toContainText(invitee.email);
  // With nothing pending there is one list, so nothing to switch.
  await expect(lists).toHaveCount(0);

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

test("an invitation is confirmed before it goes, and one address is invited at most 3 times a day", async ({
  page,
}) => {
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("owner") },
    `Limit Co ${Date.now()}`,
  );
  const typo = uniqueEmail("tpyo");
  const dialog = await openInvite(page);
  // An error under the email once pushed the role out of line beside it: each has its own row.
  await dialog.getByRole("button", { name: "Send invite" }).click();
  const email = dialog.getByLabel("Email");
  await expect(email).toHaveAttribute("aria-invalid", "true");
  const [emailBox, roleBox] = await Promise.all([
    email.boundingBox(),
    dialog.getByLabel("Role", { exact: true }).boundingBox(),
  ]);
  expect(roleBox!.x).toBeCloseTo(emailBox!.x, 0);
  expect(roleBox!.width).toBeCloseTo(emailBox!.width, 0);
  await dialog.getByLabel("Email").fill(typo);
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await expect(dialog.getByRole("status")).toContainText(`the invitation goes to ${typo}`);
  // "Change" goes back to the address as typed, and nothing was sent.
  await dialog.getByRole("button", { name: "Change" }).click();
  await expect(dialog.getByLabel("Email")).toHaveValue(typo);
  await expect(dialog.getByRole("button", { name: "Yes, send it" })).toHaveCount(0);
  expect(await hasEmail(typo, /invited you to/)).toBe(false);
  await page.keyboard.press("Escape");

  // Invite, cancel, invite again: the fourth email to one address in a day is refused, and
  // Better Auth's `resend` (which would skip the count) is refused outright.
  const target = uniqueEmail("target");
  const results = await page.evaluate(async (email) => {
    const post = (path: string, body: object) =>
      fetch(`/api/auth/organization/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const statuses: number[] = [];
    let invitationId = "";
    for (let round = 0; round < 3; round++) {
      if (invitationId) await post("cancel-invitation", { invitationId });
      const sent = await post("invite-member", { email, role: "viewer" });
      statuses.push(sent.status);
      invitationId = ((await sent.json()) as { id: string }).id;
    }
    const resend = await post("invite-member", { email, role: "viewer", resend: true });
    await post("cancel-invitation", { invitationId });
    const fourth = await post("invite-member", { email, role: "viewer" });
    return {
      statuses,
      resend: {
        status: resend.status,
        message: ((await resend.json()) as { message: string }).message,
      },
      fourth: {
        status: fourth.status,
        message: ((await fourth.json()) as { message: string }).message,
      },
    };
  }, target);
  expect(results.statuses).toEqual([200, 200, 200]);
  expect(results.resend).toEqual({
    status: 400,
    message: "To send an invitation again, cancel it and invite the address again.",
  });
  expect(results.fourth.status).toBe(400);
  expect(results.fourth.message).toContain(
    `${target} has been invited 3 times in the last 24 hours`,
  );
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

test("leaving an organization goes straight to opening or creating another", async ({
  page,
  browser,
}) => {
  const organization = `Left Co ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("left-owner") },
    organization,
  );
  const leaver = { name: "Lee Leaver", email: uniqueEmail("leaver") };
  await invite(page, leaver.email);
  const theirs = await newPerson(browser);
  await acceptAsNewUser(theirs, leaver, organization);

  await theirs.goto("/settings/organization");
  await theirs.getByRole("button", { name: "Leave organization" }).click();
  const loaded: string[] = [];
  theirs.on("request", (request) => {
    if (request.isNavigationRequest()) loaded.push(new URL(request.url()).pathname);
  });
  await theirs
    .getByRole("alertdialog")
    .getByRole("button", { name: /^Leave/ })
    .click();
  await expect(theirs.getByLabel("Organization name")).toBeVisible();
  expect(loaded).toEqual(["/organizations/new"]);
  await expect(theirs.getByText(organization)).toHaveCount(0);
});

test("the 104th member gets in and is listed, and can't join twice", async ({ page, browser }) => {
  const organization = `Crowd Co ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("crowd") },
    organization,
  );
  await addMembers(organization, 102, `crowd${Date.now()}`);
  // Viewers take no seat, so the plan's member limit doesn't matter.
  const last = { name: "Lana Last", email: uniqueEmail("last") };
  await invite(page, last.email, "Viewer");
  const lastPage = await newPerson(browser);
  await acceptAsNewUser(lastPage, last, organization);
  await expect(lastPage.getByText("Your role: Viewer")).toBeVisible();

  await lastPage.goto("/settings/members");
  await expect(lastPage.getByText(`104 people in ${organization}.`)).toBeVisible();
  const members = lastPage.getByRole("table", { name: "Members" });
  await expect(members).toContainText("Olive Owner");
  await lastPage.goto(`/settings/members?q=${encodeURIComponent(last.email)}`);
  await expect(members).toContainText("Lana Last");

  const invitation = await inviteExistingMember(organization, last.email);
  await lastPage.goto(`/accept-invitation/${invitation}`);
  await lastPage.getByRole("button", { name: "Accept" }).click();
  await expect(formError(lastPage)).toContainText("You're already a member of this organization.");
});

test("on a phone, a member's role and Remove are both readable", async ({ page }) => {
  const organization = `Pocket ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olga Owner", email: uniqueEmail("pocket") },
    organization,
  );
  await addMembers(organization, 1, `a-rather-long-address-${Date.now()}`);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/settings/members");
  const role = page.getByRole("table", { name: "Members" }).getByRole("combobox");
  await expect(role).toBeInViewport({ ratio: 1 });
  // Squeezed beside Remove it was an empty box of 44 pixels.
  expect((await role.boundingBox())!.width).toBeGreaterThan(100);
  await expect(page.getByRole("button", { name: "Remove" })).toBeInViewport({ ratio: 1 });
});

test("members show a page at a time, searchable by name or email", async ({ page }) => {
  const organization = `Crowd Co ${Date.now()}`;
  const prefix = `crowd${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("crowd") },
    organization,
  );
  await addMembers(organization, 30, prefix);

  await page.goto("/settings/members");
  const table = page.getByRole("table", { name: "Members" });
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(page.getByText(`31 people in ${organization}.`)).toBeVisible();
  // 25 rows and the header.
  await expect(table.getByRole("row")).toHaveCount(26);
  await expect(table).toContainText("Olive Owner");
  await expect(pages).toContainText("Page 1 of 2");
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/\/settings\/members\?page=2$/);
  await expect(table.getByRole("row")).toHaveCount(7);
  await expect(table).toContainText("Crowd 30");

  const search = page.getByLabel("Search members");
  await search.fill(`${prefix}-07`);
  await search.press("Enter");
  await expect(page).toHaveURL(new RegExp(`q=${prefix}-07`));
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table).toContainText("Crowd 07");
  await expect(pages).toHaveCount(0);
  // The total stays the organization's, whatever the search.
  await expect(page.getByText(`31 people in ${organization}.`)).toBeVisible();

  await search.fill("OLIVE");
  await search.press("Enter");
  await expect(page).toHaveURL(/q=OLIVE$/);
  await expect(table.getByRole("row")).toHaveCount(2);
  await expect(table).toContainText("Olive Owner");

  // A search with several pages keeps it from one page to the next.
  await search.fill(`${prefix}-`);
  await search.press("Enter");
  await expect(pages).toContainText("Page 1 of 2");
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(new RegExp(`q=${prefix}-&page=2`));
  await expect(table.getByRole("row")).toHaveCount(6);

  await search.fill("nobody-like-this");
  await search.press("Enter");
  await expect(page.getByText("No members match “nobody-like-this”.")).toBeVisible();
  await page.getByRole("link", { name: "Show everyone" }).click();
  await expect(table.getByRole("row")).toHaveCount(26);
});

test("pending invitations show a page at a time, searchable by email", async ({
  page,
  browser,
}) => {
  const prefix = `wait${Date.now()}`;
  const neighbor = `Neighbor Co ${Date.now()}`;
  await signUpWithOrganization(
    await newPerson(browser),
    { name: "Nora Neighbor", email: uniqueEmail("neighbor") },
    neighbor,
  );
  await addInvitations(neighbor, 1, `${prefix}-next-door`);
  const organization = `Waiting Co ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("waiting") },
    organization,
  );
  await addInvitations(organization, 30, prefix);

  await page.goto("/settings/members");
  const lists = page.getByRole("navigation", { name: "Members and invitations" });
  const list = page.getByRole("list", { name: "Pending invitations" });
  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(page.getByRole("table", { name: "Members" })).toContainText("Olive Owner");
  await expect(list).toHaveCount(0);
  // The expired one and the other organization's aren't counted.
  await lists.getByRole("link", { name: "Pending invitations 30" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(25);
  await expect(list.getByRole("listitem").first()).toContainText(`${prefix}-01@example.com`);
  await expect(page.getByRole("table", { name: "Members" })).toHaveCount(0);
  await pages.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/\?tab=invitations&page=2$/);
  await expect(list.getByRole("listitem")).toHaveCount(5);

  const search = page.getByLabel("Search invitations");
  await search.fill(`${prefix}-07`);
  await search.press("Enter");
  await expect(page).toHaveURL(new RegExp(`tab=invitations&q=${prefix}-07$`));
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: `Cancel invitation for ${prefix}-07` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke invitation" }).click();
  await expect(page.getByText(`No invitations match “${prefix}-07”.`)).toBeVisible();
  await page.getByRole("link", { name: "Show all invitations" }).click();
  await expect(list.getByRole("listitem")).toHaveCount(25);
  await expect(page.getByText("29 invitations wait for an answer.")).toBeVisible();

  for (const hidden of ["expired", "next-door"]) {
    await page.goto(`/settings/members?tab=invitations&q=${prefix}-${hidden}`);
    await expect(page.getByText(`No invitations match “${prefix}-${hidden}”.`)).toBeVisible();
  }

  // Someone looked for among the members who has only been invited so far is found all the same.
  await page.goto(`/settings/members?q=${prefix}-12`);
  await expect(page).toHaveURL(new RegExp(`q=${prefix}-12&tab=invitations$`));
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(lists.getByRole("link", { name: "Pending invitations 1" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  // Canceling it stays on the invitations.
  await page.getByRole("button", { name: `Cancel invitation for ${prefix}-12` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Revoke invitation" }).click();
  await expect(page.getByText(`No invitations match “${prefix}-12”.`)).toBeVisible();
  await lists.getByRole("link", { name: "Members 0" }).click();
  await expect(page.getByText(`No members match “${prefix}-12”.`)).toBeVisible();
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

  // A switch that fails says why: the menu has closed by then.
  await page.route("**/organization/set-active", (route) => route.abort("internetdisconnected"));
  await page.getByRole("button", { name: "Switch organization" }).click();
  await page.getByRole("menuitem", { name: "First Org" }).click();
  await expect(toastWith(page, "Couldn't reach the server")).toBeVisible();
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(/Second Org/);
  await page.unroute("**/organization/set-active");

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
  // Save is on only while the name differs from the saved one.
  const save = page.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Organization name").fill("New Name");
  await save.click();
  await expect(toastWith(page, "Organization renamed")).toBeVisible();
  await expect(save).toBeDisabled();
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

  // Better Auth's own immediate delete is closed, so the 30 days can't be skipped.
  const direct = await page.evaluate(async () => {
    const organizations = await fetch("/api/auth/organization/list").then((r) => r.json());
    const response = await fetch("/api/auth/organization/delete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ organizationId: organizations[0].id }),
    });
    return response.status;
  });
  expect(direct).toBe(404);
  await page.goto("/settings/organization");
  await expect(page.getByRole("button", { name: "Delete organization" })).toBeVisible();

  // So are the others the app doesn't use: they'd read or change things past its own pages.
  const { request } = page;
  for (const path of ["list-sessions", "list-accounts", "organization/list-members"]) {
    expect((await request.get(`/api/auth/${path}`)).status(), path).toBe(404);
  }
});

test("a deletion called off while the daily job runs is not carried out", async ({
  page,
  browser,
}) => {
  const run = Date.now();
  const pages = new Map<string, Page>();
  for (const [name, owner] of [
    [`Due One ${run}`, page],
    [`Due Two ${run}`, await newPerson(browser)],
  ] as const) {
    await signUpWithOrganization(owner, { name: "Dee Leter", email: uniqueEmail("due") }, name);
    pages.set(name, owner);
  }
  const names = [...pages.keys()];

  const client = postgres(process.env.DATABASE_URL!, { max: 3, onnotice: () => {} });
  try {
    await client`
      insert into organization_deletion (organization_id, delete_after)
      select id, now() - interval '1 day' from organization where name in ${client(names)}`;
    for (const owner of pages.values()) await owner.goto("/settings/organization");

    // The job itself, stopped at the first of the two for as long as the other's owner needs.
    let deleting: string | undefined;
    let tooLate: Promise<number> | undefined;
    const db = drizzle({ client, schema, casing: "snake_case" });
    await removeDueOrganizations({ env: {} as Env, db }, new Date(), [
      async ([id]) => {
        if (deleting) return;
        [{ name: deleting }] = await client<[{ name: string }]>`
          select name from organization where id = ${id!}`;
        // Calling off the one being deleted waits for the job, and then finds nothing to call off.
        tooLate = client`delete from organization_deletion where organization_id = ${id!}`.then(
          ({ count }) => count,
        );
        const other = pages.get(names.find((name) => name !== deleting)!)!;
        await other.getByRole("button", { name: "Cancel deletion" }).click();
        await other
          .getByRole("alertdialog")
          .getByRole("button", { name: "Cancel deletion" })
          .click();
        await expect(other.getByRole("button", { name: "Delete organization" })).toBeVisible();
        // Scheduled again since, for later: the job goes by the new date.
        await client`
          insert into organization_deletion (organization_id, delete_after)
          select id, now() + interval '30 days' from organization
          where name in ${client(names)} and name <> ${deleting}`;
      },
    ]);
    expect(await tooLate).toBe(0);

    const left = await client`select name from organization where name in ${client(names)}`;
    expect(left.map(({ name }) => name as string)).toEqual(
      names.filter((name) => name !== deleting),
    );
  } finally {
    // Not left due for a retry of this test, whose job would take them first.
    await client`
      delete from organization_deletion
      where organization_id in (select id from organization where name in ${client(names)})`;
    await client.end();
  }
});
