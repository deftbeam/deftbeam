import type { Page } from "@playwright/test";
import postgres from "postgres";

import { expect, submitSignUp, toastWith, type TestUser } from "./fixtures";
import { latestEmailLink } from "./outbox";

/**
 * Adds `count` members to the organization straight in the database (`<prefix>-01@example.com`
 * and on, joined in that order after its owner): long member lists without inviting each one.
 */
export async function addMembers(organizationName: string, count: number, prefix: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [organization] = await sql<{ id: string }[]>`
      select id from organization where name = ${organizationName}`;
    const start = Date.now();
    for (let index = 1; index <= count; index++) {
      const number = String(index).padStart(2, "0");
      const userId = `test_${crypto.randomUUID()}`;
      const at = new Date(start + index * 1000);
      await sql`
        insert into "user" (id, name, email, email_verified, created_at, updated_at)
        values (${userId}, ${`Crowd ${number}`}, ${`${prefix}-${number}@example.com`}, true, ${at}, ${at})`;
      await sql`
        insert into member (id, organization_id, user_id, role, created_at)
        values (${`test_${crypto.randomUUID()}`}, ${organization!.id}, ${userId}, 'member', ${at})`;
    }
  } finally {
    await sql.end();
  }
}

/** Leaves a member an open invitation, as when they were added another way after it was sent. */
export async function inviteExistingMember(organizationName: string, email: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const id = `test_${crypto.randomUUID()}`;
    await sql`
      insert into invitation (id, organization_id, email, role, status, expires_at, inviter_id)
      select ${id}, organization.id, ${email}, 'viewer', 'pending', now() + interval '1 day', member.user_id
      from organization join member on member.organization_id = organization.id and member.role = 'owner'
      where organization.name = ${organizationName}`;
    return id;
  } finally {
    await sql.end();
  }
}

/**
 * Gives an organization `count` open invitations straight in the database, oldest first, and one
 * that has expired ("<prefix>-expired@example.com").
 */
export async function addInvitations(organizationName: string, count: number, prefix: string) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    const [owner] = await sql<{ organizationId: string; userId: string }[]>`
      select organization.id as "organizationId", member.user_id as "userId"
      from organization join member on member.organization_id = organization.id and member.role = 'owner'
      where organization.name = ${organizationName}`;
    const start = Date.now();
    const day = 24 * 60 * 60 * 1000;
    for (let index = 0; index <= count; index++) {
      const name = index === 0 ? "expired" : String(index).padStart(2, "0");
      await sql`
        insert into invitation (id, organization_id, email, role, status, expires_at, inviter_id, created_at)
        values (${`test_${crypto.randomUUID()}`}, ${owner!.organizationId}, ${`${prefix}-${name}@example.com`},
          'viewer', 'pending', ${new Date(start + (index === 0 ? -day : day))}, ${owner!.userId},
          ${new Date(start + index * 1000)})`;
    }
  } finally {
    await sql.end();
  }
}

/** Opens the invite dialog in Settings > Members and returns it. */
export async function openInvite(page: Page) {
  await page.goto("/settings/members");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  return page.getByRole("dialog");
}

/** Sends an invitation from Settings > Members. */
export async function invite(
  page: Page,
  email: string,
  role: "Member" | "Admin" | "Billing manager" | "Viewer" = "Member",
) {
  const dialog = await openInvite(page);
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Role", { exact: true }).selectOption({ label: role });
  await dialog.getByRole("button", { name: "Send invite" }).click();
  // The address is shown back once before the email goes.
  await expect(dialog.getByRole("status")).toContainText(`the invitation goes to ${email}`);
  await dialog.getByRole("button", { name: "Yes, send it" }).click();
  await expect(toastWith(page, `Invitation sent to ${email}`)).toBeVisible();
  // The dialog stays open for the next invitation; closing it shows the page behind it again.
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

/** The invitee follows the email link as a brand-new user: sign up, verify, accept. */
export async function acceptAsNewUser(page: Page, invitee: TestUser, organization: string) {
  const inviteLink = await latestEmailLink(
    invitee.email,
    new RegExp(`invited you to ${organization}`),
  );
  await page.goto(inviteLink);
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Faccept-invitation%2F/);

  await page.getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/sign-up\?callbackUrl=%2Faccept-invitation%2F/);
  await submitSignUp(page, invitee);

  // Confirming the email returns to the invitation, already signed in.
  await page.goto(await latestEmailLink(invitee.email, /Confirm your email/));
  await expect(page).toHaveURL(/\/accept-invitation\//);
  await expect(page.getByRole("heading", { name: `Join ${organization}` })).toBeVisible();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}
