import type { Page } from "@playwright/test";

import { createOrganization, expect, signUpWithOrganization } from "./fixtures";
import { uniqueEmail } from "./outbox";

// The active organization belongs to the session, so all tabs share it: switching in one leaves the
// others showing the organization they were opened on (docs/organizations.md, "Several tabs").

/** How a refusal starts, in a tab from staleTab(). */
export const SWITCHED = "You're now working in Active Org";

export const switcher = (page: Page) => page.getByRole("button", { name: "Switch organization" });

export async function switchTo(page: Page, name: string) {
  await switcher(page).click();
  await page.getByRole("menuitem", { name }).click();
  await expect(switcher(page)).toHaveText(new RegExp(name));
}

/**
 * A tab showing "Shown Org" at `path`, and another whose switch made "Active Org" the active one.
 * `prepare` runs first with "Shown Org" active: a plan, or a record its page needs.
 */
export async function staleTab(active: Page, path: string, prepare?: () => Promise<void>) {
  await signUpWithOrganization(
    active,
    { name: "Tab Hopper", email: uniqueEmail("tabs") },
    "Active Org",
  );
  await active.goto("/organizations/new");
  await createOrganization(active, "Shown Org");
  await prepare?.();
  const shown = await active.context().newPage();
  await shown.goto(path);
  await expect(switcher(shown)).toHaveText(/Shown Org/);
  await switchTo(active, "Active Org");
  return shown;
}
