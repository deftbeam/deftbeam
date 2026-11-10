import { currentPlan, planCard } from "../e2e/support/billing";
import { expect, newPerson, signUpWithOrganization, test } from "../e2e/support/fixtures";
import { uniqueEmail } from "../e2e/support/outbox";
import { acceptAsNewUser, invite } from "../e2e/support/team";

// BILLING_PROVIDER=none: a deployment before payments are set up (the README's Deploy button).
// Everyone stays on Free; the plans are shown, but nothing offers a checkout.

test("the owner sees the plans, no checkout, and how to set payments up", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Nora Owner", email: uniqueEmail("nobill-owner") },
    `Unbilled Co ${Date.now()}`,
  );
  await page.goto("/settings/billing");

  await expect(currentPlan(page)).toContainText("Free plan");
  await expect(currentPlan(page)).toContainText("Paid plans aren't available yet");
  await expect(currentPlan(page)).toContainText("Payments aren't set up on this deployment yet");
  await expect(planCard(page, "Pro")).toBeVisible();
  await expect(planCard(page, "Pro").getByRole("button")).toHaveCount(0);
  await expect(planCard(page, "Business").getByRole("button")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Manage billing" })).toHaveCount(0);
});

test("a member is told paid plans aren't available, without the setup details", async ({
  page,
  browser,
}) => {
  const organization = `Unbilled Team ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Nora Owner", email: uniqueEmail("nobill-lead") },
    organization,
  );
  const member = { name: "Milo Member", email: uniqueEmail("nobill-member") };
  await invite(page, member.email);

  const memberPage = await newPerson(browser);
  await acceptAsNewUser(memberPage, member, organization);
  await memberPage.goto("/settings/billing");

  await expect(currentPlan(memberPage)).toContainText("Paid plans aren't available yet");
  await expect(currentPlan(memberPage)).not.toContainText("Payments aren't set up");
  await expect(currentPlan(memberPage)).not.toContainText("Only owners and admins");
});

test("the webhook refuses every event", async ({ request }) => {
  const response = await request.post("/api/billing/webhook", {
    data: { type: "customer.subscription.updated" },
  });
  expect(response.status()).toBe(400);
});
