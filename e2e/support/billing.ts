import type { Page } from "@playwright/test";

import { PLANS } from "../../src/lib/billing/plans";
import { expect, formMessage, signUpWithOrganization } from "./fixtures";
import { uniqueEmail } from "./outbox";

// Billing steps against BILLING_PROVIDER=local: checkout and the customer portal are pages in the
// app that deliver signed webhooks to /api/billing/webhook, the same route Stripe calls.

/** The Pro plan's free trial in days (0: none), from src/config/plans.ts like the app. */
export const PRO_TRIAL_DAYS = PLANS.pro.trialDays;

export const currentPlan = (page: Page) => page.getByRole("region", { name: "Current plan" });
export const usage = (page: Page) => page.getByTestId("usage-members");
export const planCard = (page: Page, plan: string) =>
  page.getByRole("region", { name: `${plan} plan`, exact: true });

/** Checks out a plan from its card (a free trial the first time, when the plan has one). */
export async function subscribe(page: Page, plan: "Pro" | "Business" = "Pro") {
  await page.goto("/settings/billing");
  await planCard(page, plan).getByRole("button").click();
  await expect(page).toHaveURL(/\/billing\/local\/checkout\?token=/);
  await page.getByRole("button", { name: "Pay with test card" }).click();
  await expect(page).toHaveURL(/\/settings\/billing\?checkout=success$/);
  await expect(formMessage(page)).toContainText(`You're on the ${plan} plan`);
}

/** Does something in the customer portal, which opens in a new tab, then goes on in the app's. */
export async function inPortal(page: Page, action: string) {
  await page.goto("/settings/billing");
  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Manage billing" }).click();
  const portal = await opened;
  await expect(portal).toHaveURL(/\/billing\/local\/portal\?token=/);
  // The action is a Server Action that delivers its webhooks before answering, so wait for its
  // response: leaving earlier can beat the webhook.
  const done = portal.waitForResponse(
    (response) =>
      response.request().method() === "POST" && /\/billing\/local\/portal/.test(response.url()),
  );
  await portal.getByRole("button", { name: action, exact: true }).click();
  await done;
  await portal.getByRole("link", { name: "Return to app" }).click();
  await expect(portal).toHaveURL(/\/settings\/billing$/);
  await portal.close();
  await page.reload();
}

export async function newOrganization(page: Page) {
  const name = `Billing Co ${Date.now()}`;
  const email = uniqueEmail("buyer");
  await signUpWithOrganization(page, { name: "Bea Buyer", email }, name);
  return { name, email };
}
