import type { Page } from "@playwright/test";

import {
  createOrganization,
  expect,
  formError,
  signUpWithOrganization,
  test,
} from "./support/fixtures";
import { PRO_TRIAL_DAYS } from "./support/billing";
import { uniqueEmail } from "./support/outbox";

async function createProject(page: Page, name: string, description = "") {
  await page.goto("/projects");
  await page.getByLabel("Project name").fill(name);
  if (description) await page.getByLabel("Description (optional)").fill(description);
  await page.getByRole("button", { name: "Create project" }).click();
}

const projectList = (page: Page) => page.getByRole("list", { name: "Projects" });

test("create projects up to the plan limit, then upgrade for more", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Pat Projects", email: uniqueEmail("proj") },
    "Project Co",
  );

  for (const name of ["Alpha", "Beta", "Gamma"]) {
    await createProject(page, name);
    await expect(projectList(page)).toContainText(name);
  }
  await expect(page.getByTestId("usage-projects")).toHaveText("3 of 3 projects on the Free plan");

  // At the limit the server refuses, says why, and keeps what was typed.
  await createProject(page, "Delta", "Over the limit");
  await expect(formError(page)).toContainText("The Free plan allows 3 projects");
  await expect(page.getByLabel("Project name")).toHaveValue("Delta");
  await expect(projectList(page)).not.toContainText("Delta");

  await page.goto("/settings/billing");
  // A first subscription may start with the plan's free trial, which unlocks it all the same.
  await page
    .getByRole("button", {
      name: PRO_TRIAL_DAYS > 0 ? `Try Pro free for ${PRO_TRIAL_DAYS} days` : "Upgrade to Pro",
    })
    .click();
  await page.getByRole("button", { name: "Pay with test card" }).click();
  await expect(page).toHaveURL(/checkout=success/);

  await createProject(page, "Delta");
  await expect(projectList(page)).toContainText("Delta");
  await expect(page.getByTestId("usage-projects")).toHaveText("4 of 50 projects on the Pro plan");
});

test("a project needs a name", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Val Idate", email: uniqueEmail("valid") },
    "Valid Co",
  );
  await createProject(page, "   ");
  await expect(page.getByText("Enter a name")).toBeVisible();
});

test("open and delete a project", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Del Eter", email: uniqueEmail("delproj") },
    "Delete Co",
  );
  await createProject(page, "Doomed", "Will not survive this test");

  await projectList(page)
    .getByRole("link", { name: /Doomed/ })
    .click();
  await expect(page).toHaveURL(/\/projects\/[\w-]+$/);
  await expect(page.getByRole("heading", { name: "Doomed" })).toBeVisible();
  await expect(
    page.getByText("Will not survive this test").filter({ visible: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Delete project" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByText("No projects yet")).toBeVisible();
});

test("another organization's project is not found, even by direct URL", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Tess Tenant", email: uniqueEmail("tenant") },
    "Org A",
  );
  await createProject(page, "Secret plan");
  await projectList(page)
    .getByRole("link", { name: /Secret plan/ })
    .click();
  await expect(page).toHaveURL(/\/projects\/[\w-]+$/);
  const projectUrl = page.url();

  // Same user, second organization: the project must not leak across the boundary.
  await page.getByRole("button", { name: "Switch organization" }).click();
  await page.getByRole("menuitem", { name: "Create organization" }).click();
  await createOrganization(page, "Org B");

  await page.goto("/projects");
  await expect(page.getByText("No projects yet")).toBeVisible();
  await page.goto(projectUrl);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByText("Secret plan").filter({ visible: true })).toHaveCount(0);

  // Back in its own organization, it's there again.
  await page.getByRole("button", { name: "Switch organization" }).click();
  await page.getByRole("menuitem", { name: "Org A" }).click();
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(/Org A/);
  await page.goto(projectUrl);
  await expect(page.getByRole("heading", { name: "Secret plan" })).toBeVisible();
});
