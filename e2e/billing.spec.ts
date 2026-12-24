import {
  currentPlan,
  inPortal,
  newOrganization,
  planCard,
  PRO_TRIAL_DAYS,
  subscribe,
  usage,
} from "./support/billing";
import { expect, formError, test, toastWith } from "./support/fixtures";
import { hasEmail, uniqueEmail } from "./support/outbox";
import { openInvite } from "./support/team";

// These run against BILLING_PROVIDER=local (see ./support/billing.ts).

test("upgrade unlocks the plan; canceling keeps it until the end; ending reverts to Free", async ({
  page,
}) => {
  await newOrganization(page);
  await page.goto("/settings/billing");
  await expect(currentPlan(page)).toContainText("Free plan");
  await expect(usage(page)).toHaveText("1 of 3");
  // Next to the buttons that lead to a payment: this deployment's payments aren't real.
  await expect(page.getByTestId("payment-mode")).toHaveText(
    "Test payments: no real money is charged.",
  );

  await subscribe(page, "Pro");
  await expect(currentPlan(page)).toContainText("Pro plan");
  await expect(usage(page)).toHaveText("1 of 10");
  if (PRO_TRIAL_DAYS > 0) {
    await expect(currentPlan(page)).toContainText("Trial");
    await expect(currentPlan(page)).toContainText(`(${PRO_TRIAL_DAYS} days left)`);
    // The trial ends and the first payment goes through.
    await inPortal(page, "Simulate the trial ending");
  }
  await expect(currentPlan(page)).toContainText("Active");
  await expect(currentPlan(page)).toContainText("Renews on");

  await inPortal(page, "Cancel at period end");
  await expect(currentPlan(page)).toContainText("Pro plan");
  await expect(currentPlan(page)).toContainText("Your plan ends on");

  await inPortal(page, "End subscription now");
  await expect(currentPlan(page)).toContainText("Free plan");
  await expect(usage(page)).toHaveText("1 of 3");

  // Subscribing again is paid from the start (one trial per organization).
  await expect(planCard(page, "Pro")).not.toContainText("free trial");
  await expect(planCard(page, "Pro").getByRole("button")).toHaveText("Upgrade to Pro");
});

test("switching plans in the portal changes the limits", async ({ page }) => {
  await newOrganization(page);
  await subscribe(page, "Pro");
  await inPortal(page, "Switch to Business (yearly)");
  await expect(currentPlan(page)).toContainText("Business plan");
  await expect(usage(page)).toHaveText("1 of 50");

  // The plan cards open on the subscription's interval, and offer the other one for its plan.
  const intervals = page.getByRole("radiogroup", { name: "Billing interval" });
  await expect(intervals.getByRole("radio", { name: /Yearly/ })).toBeChecked();
  await intervals.getByRole("radio", { name: "Monthly" }).click();
  await page.getByRole("button", { name: "Switch to monthly billing" }).click();
  // The local provider (like Stripe) makes the change in its portal.
  await expect(page).toHaveURL(/\/billing\/local\/portal\?token=/);
});

test("with a provider whose portal changes plans, the change page leads back to billing", async ({
  page,
}) => {
  // The local provider, like Stripe, changes plans in its portal: the confirmation page is only
  // for providers that change plans in the app (Paddle), so here it sends people back.
  await newOrganization(page);
  await page.goto("/settings/billing");
  await subscribe(page, "Pro");
  await page.goto("/settings/billing/change?plan=business&interval=monthly");
  await expect(page).toHaveURL(/\/settings\/billing$/);
  await expect(currentPlan(page)).toContainText("Pro plan");
});

test("a failed payment emails the owner and keeps access while retrying", async ({ page }) => {
  const { name: organization, email } = await newOrganization(page);
  await subscribe(page);

  await inPortal(page, "Simulate a failed payment");
  await expect(currentPlan(page)).toContainText("Past due");
  await expect(currentPlan(page)).toContainText("Pro plan");
  await expect(currentPlan(page)).toContainText("Your last payment failed");
  await expect
    .poll(() => hasEmail(email, new RegExp(`Payment failed for ${organization}`)))
    .toBe(true);

  await inPortal(page, "Simulate a successful retry");
  await expect(currentPlan(page)).toContainText("Active");
  await expect(currentPlan(page)).not.toContainText("Your last payment failed");
});

test("the plan's member limit blocks invitations until an upgrade", async ({ page }) => {
  await newOrganization(page);
  const invite = async (email: string) => {
    const dialog = await openInvite(page);
    await dialog.getByLabel("Email").fill(email);
    await dialog.getByRole("button", { name: "Send invite" }).click();
    await dialog.getByRole("button", { name: "Yes, send it" }).click();
  };

  // Free allows 3 seats: the owner plus two pending invitations.
  for (const seat of ["seat2", "seat3"]) {
    const email = uniqueEmail(seat);
    await invite(email);
    await expect(toastWith(page, `Invitation sent to ${email}`)).toBeVisible();
  }
  await invite(uniqueEmail("seat4"));
  await expect(formError(page)).toContainText("The Free plan allows 3 members");

  await subscribe(page, "Pro");
  await expect(usage(page)).toHaveText("3 of 10");
  const fourth = uniqueEmail("seat4");
  await invite(fourth);
  await expect(toastWith(page, `Invitation sent to ${fourth}`)).toBeVisible();
});

test("an organization with an active subscription can't be deleted", async ({ page }) => {
  const { name: organization } = await newOrganization(page);
  await subscribe(page);

  await page.goto("/settings/organization");
  await page.getByRole("button", { name: "Delete organization" }).click();
  await page.getByLabel(`Type ${organization} to confirm`).fill(organization);
  await page.getByRole("button", { name: "Delete in 30 days" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Cancel the subscription");
});

test("the webhook rejects unsigned and forged events", async ({ request }) => {
  const forged = {
    id: "evt_forged",
    type: "subscription.changed",
    subscription: {
      organizationId: "org_x",
      customerId: "cus_x",
      subscriptionId: "sub_x",
      plan: "business",
      interval: "yearly",
      status: "active",
      currentPeriodEnd: null,
      cancelAt: null,
    },
  };
  const unsigned = await request.post("/api/billing/webhook", { data: forged });
  expect(unsigned.status()).toBe(400);

  const badSignature = await request.post("/api/billing/webhook", {
    data: forged,
    headers: { "x-local-billing-signature": "not-a-real-signature" },
  });
  expect(badSignature.status()).toBe(400);
});
