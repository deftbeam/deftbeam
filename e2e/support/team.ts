import type { Page } from "@playwright/test";

import { expect, submitSignUp, toastWith, type TestUser } from "./fixtures";
import { latestEmailLink } from "./outbox";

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
