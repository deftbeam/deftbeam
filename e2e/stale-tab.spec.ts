import type { Page } from "@playwright/test";

import { currentPlan, planCard } from "./support/billing";
import { expect, formMessage, test, toastWith } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";
import { staleTab, SWITCHED, switcher, switchTo } from "./support/tabs";

// What someone does in a tab still showing another organization must never happen to the active one
// (./support/tabs.ts).

test("a tab left on another organization deletes and creates nothing in the active one", async ({
  page: active,
}) => {
  const shown = await staleTab(active, "/settings/organization");

  await shown.getByRole("button", { name: "Delete organization" }).click();
  await shown.getByLabel("Type Shown Org to confirm").fill("Shown Org");
  await shown.getByRole("button", { name: "Delete in 30 days" }).click();
  await expect(formMessage(shown)).toContainText(SWITCHED);
  await shown.keyboard.press("Escape");

  // Following a link keeps the header, which still names the other organization, over the active
  // one's page: what it creates is refused too, as the header is what people go by.
  await shown.getByRole("link", { name: "Projects" }).first().click();
  await expect(shown).toHaveURL(/\/projects$/);
  await expect(switcher(shown)).toHaveText(/Shown Org/);
  await shown.getByRole("button", { name: "New project" }).click();
  const dialog = shown.getByRole("dialog");
  await dialog.getByLabel("Project name").fill("Misplaced");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(formMessage(shown)).toContainText(SWITCHED);
  await expect(dialog.getByLabel("Project name")).toHaveValue("Misplaced");

  await active.goto("/settings/organization");
  await expect(active.getByRole("button", { name: "Delete organization" })).toBeVisible();
  await active.goto("/projects");
  await expect(active.getByTestId("usage-projects")).toContainText("0 of");

  // Loaded again, the tab shows the active organization and works.
  await shown.reload();
  await expect(switcher(shown)).toHaveText(/Active Org/);
  await shown.getByRole("button", { name: "New project" }).click();
  await dialog.getByLabel("Project name").fill("In its place");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(shown.getByRole("link", { name: /In its place/ })).toBeVisible();
});

test("a tab left on another organization keeps a scheduled deletion of the active one", async ({
  page: active,
}) => {
  const shown = await staleTab(active, "/dashboard");
  const scheduleHere = async (page: Page, name: string) => {
    await page.goto("/settings/organization");
    await page.getByRole("button", { name: "Delete organization" }).click();
    await page.getByLabel(`Type ${name} to confirm`).fill(name);
    await page.getByRole("button", { name: "Delete in 30 days" }).click();
    await expect(page.getByRole("button", { name: "Cancel deletion" })).toBeVisible();
  };
  await scheduleHere(active, "Active Org");
  await switchTo(active, "Shown Org");
  await scheduleHere(shown, "Shown Org");
  await switchTo(active, "Active Org");

  await shown.getByRole("button", { name: "Cancel deletion" }).click();
  await shown.getByRole("alertdialog").getByRole("button", { name: "Cancel deletion" }).click();
  await expect(formMessage(shown)).toContainText(SWITCHED);
  await active.goto("/settings/organization");
  await expect(active.getByRole("button", { name: "Cancel deletion" })).toBeVisible();
});

test("a tab left on another organization invites no one to the active one, nor renames or exports it", async ({
  page: active,
}) => {
  const shown = await staleTab(active, "/settings/organization");
  const exported = await shown.request.get(
    (await shown.getByRole("link", { name: "Export organization data" }).getAttribute("href"))!,
  );
  expect(exported.status()).toBe(409);
  await shown.getByLabel("Organization name").fill("Renamed Org");
  await shown.getByRole("button", { name: "Save" }).click();
  await expect(formMessage(shown)).toContainText(SWITCHED);

  // The members listed now are the active organization's, under the other one's name.
  await shown.getByRole("link", { name: "Members" }).first().click();
  await expect(shown.getByRole("button", { name: "Invite", exact: true })).toBeVisible();
  await expect(switcher(shown)).toHaveText(/Shown Org/);
  const invitee = uniqueEmail("nobody");
  await shown.getByRole("button", { name: "Invite", exact: true }).click();
  const dialog = shown.getByRole("dialog");
  await dialog.getByLabel("Email").fill(invitee);
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await dialog.getByRole("button", { name: "Yes, send it" }).click();
  await expect(formMessage(shown)).toContainText(SWITCHED);
  await shown.keyboard.press("Escape");

  await active.goto("/settings/organization");
  await expect(active.getByLabel("Organization name")).toHaveValue("Active Org");
  await active.goto("/settings/members?tab=invitations");
  await expect(active.getByText(invitee)).toHaveCount(0);

  // Loaded again, the tab works on what it shows: the header names the active organization.
  await shown.goto("/settings/organization");
  await shown.getByLabel("Organization name").fill("Renamed Org");
  await shown.getByRole("button", { name: "Save" }).click();
  await expect(toastWith(shown, "Organization renamed")).toBeVisible();
  await expect(switcher(shown)).toHaveText(/Renamed Org/);
});

test("a tab left on another organization still acts on nothing after following a link", async ({
  page: active,
}) => {
  const shown = await staleTab(active, "/dashboard");
  await shown.getByRole("link", { name: "Settings" }).first().click();
  // The active organization's page, under the header of the other one, which people go by.
  await expect(shown.getByLabel("Organization name")).toHaveValue("Active Org");
  await expect(switcher(shown)).toHaveText(/Shown Org/);

  await shown.getByRole("button", { name: "Delete organization" }).click();
  await shown.getByLabel("Type Active Org to confirm").fill("Active Org");
  await shown.getByRole("button", { name: "Delete in 30 days" }).click();
  await expect(shown.getByRole("alertdialog")).toContainText(SWITCHED);
  await shown.keyboard.press("Escape");

  await shown.getByRole("button", { name: "Leave organization" }).click();
  await shown.getByRole("alertdialog").getByRole("button", { name: "Leave", exact: true }).click();
  await expect(shown.getByRole("alertdialog")).toContainText(SWITCHED);
  await shown.keyboard.press("Escape");

  await shown.getByRole("link", { name: "Export organization data" }).click();
  await expect(shown.getByText("You switched to another organization")).toBeVisible();

  await active.goto("/settings/organization");
  await expect(active.getByLabel("Organization name")).toHaveValue("Active Org");
  await expect(active.getByRole("button", { name: "Delete organization" })).toBeVisible();
});

test("a tab left on another organization opens no checkout for the active one", async ({
  page: active,
}) => {
  const shown = await staleTab(active, "/settings/billing");
  await planCard(shown, "Pro").getByRole("button").click();
  // The billing page of the active organization, header included, and why it's that one.
  await expect(formMessage(shown)).toContainText(SWITCHED);
  await expect(switcher(shown)).toHaveText(/Active Org/);
  await expect(currentPlan(shown)).toContainText("Free");

  // From here on the tab shows the active organization, so choosing a plan there works.
  await planCard(shown, "Pro").getByRole("button").click();
  await expect(shown).toHaveURL(/\/billing\/local\/checkout\?token=/);
});
