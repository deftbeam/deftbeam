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

// The form is in a dialog the "New project" button opens.
async function openNewProject(page: Page) {
  await page.goto("/projects");
  await page.getByRole("button", { name: "New project" }).click();
  return page.getByRole("dialog");
}

async function submitProject(page: Page, name: string, description = "") {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Project name").fill(name);
  if (description) await dialog.getByLabel("Description (optional)").fill(description);
  await dialog.getByRole("button", { name: "Create project" }).click();
}

async function createProject(page: Page, name: string, description = "") {
  await openNewProject(page);
  await submitProject(page, name, description);
}

const projectList = (page: Page) => page.getByRole("list", { name: "Projects" });

test("create projects up to the plan limit, then upgrade for more", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Pat Projects", email: uniqueEmail("proj") },
    "Project Co",
  );

  for (const name of ["Alpha", "Beta"]) {
    await createProject(page, name);
    await expect(projectList(page)).toContainText(name);
  }

  // Two tabs open the form one project below the limit. The server lets one through, then
  // refuses the other, says why, and keeps what was typed.
  const other = await page.context().newPage();
  await openNewProject(other);
  await createProject(page, "Gamma");
  await expect(projectList(page)).toContainText("Gamma");
  await submitProject(other, "Delta", "Over the limit");
  await expect(formError(other)).toContainText("The Free plan allows 3 projects");
  await expect(other.getByRole("dialog").getByLabel("Project name")).toHaveValue("Delta");
  await other.close();

  // At the limit the page offers bigger plans instead of the form.
  await page.goto("/projects");
  await expect(page.getByTestId("usage-projects")).toHaveText("3 of 3 projects on the Free plan");
  await expect(projectList(page)).not.toContainText("Delta");
  await expect(page.getByRole("button", { name: "New project" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "See plans" })).toBeVisible();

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

test("a click outside the new project dialog keeps what was typed; Cancel closes it", async ({
  page,
}) => {
  await signUpWithOrganization(
    page,
    { name: "Stray Click", email: uniqueEmail("stray") },
    "Stray Co",
  );
  const dialog = await openNewProject(page);
  await dialog.getByLabel("Project name").fill("Half typed");
  // The backdrop's top-left corner, well away from the dialog in the middle.
  await page.mouse.click(5, 5);
  await expect(dialog.getByLabel("Project name")).toHaveValue("Half typed");

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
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
  const dialog = page.getByRole("alertdialog");
  const confirm = dialog.getByRole("button", { name: "Delete project" });
  // A dropped connection says so and leaves the button usable.
  await page.route("**/projects/*", (route) =>
    route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue(),
  );
  await confirm.click();
  await expect(dialog).toContainText("Couldn't reach the server");
  await expect(confirm).toBeEnabled();
  await page.unroute("**/projects/*");
  await confirm.click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByText("No projects yet")).toBeVisible();
});

test("confirming after the session ended leads to sign-in, not to an error", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Tim Out", email: uniqueEmail("ended") }, "Ended Co");
  await createProject(page, "Kept");
  await projectList(page).getByRole("link", { name: /Kept/ }).click();
  await page.getByRole("button", { name: "Delete project" }).click();

  // As when it was signed out from another device: the browser still sends its cookie.
  const cookies = await page.context().cookies();
  await page
    .context()
    .addCookies(
      cookies
        .filter(({ name }) => name.includes("session"))
        .map((cookie) => ({ ...cookie, value: "ended" })),
    );
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page).toHaveURL(/\/sign-in\?session=ended/);
});

test("a page number past the end shows the last page, and one page has no page links", async ({
  page,
}) => {
  await signUpWithOrganization(
    page,
    { name: "Paige Pager", email: uniqueEmail("pages") },
    `Pages Co ${Date.now()}`,
  );
  await createProject(page, "Only one");
  await expect(projectList(page)).toContainText("Only one");
  for (const asked of ["9", "abc"]) {
    await page.goto(`/projects?page=${asked}`);
    await expect(projectList(page)).toContainText("Only one");
    await expect(page.getByRole("navigation", { name: "Pages" })).toHaveCount(0);
  }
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
