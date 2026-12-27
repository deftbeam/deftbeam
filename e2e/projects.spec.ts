import type { Page } from "@playwright/test";

import {
  createOrganization,
  expect,
  formError,
  newPerson,
  signUpWithOrganization,
  test,
} from "./support/fixtures";
import { PRO_TRIAL_DAYS } from "./support/billing";
import { uniqueEmail } from "./support/outbox";
import { acceptAsNewUser, invite } from "./support/team";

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

test("the project dialog stays open until its answer is in", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Imp Atient", email: uniqueEmail("impatient") },
    "Wait Co",
  );
  const dialog = await openNewProject(page);
  let letThrough!: () => void;
  const held = new Promise<void>((resolve) => (letThrough = resolve));
  await page.route("**/projects", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });

  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("button", { name: "Close" })).toBeDisabled();

  // The refusal shows where it was asked for, and then the dialog closes as usual.
  letThrough();
  await expect(dialog.getByText("Enter a name")).toBeVisible();
  await page.keyboard.press("Escape");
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

test("edit a project", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Edie Tor", email: uniqueEmail("edit") }, "Edit Co");
  await createProject(page, "Draft", "First words");
  await projectList(page).getByRole("link", { name: /Draft/ }).click();
  await page.getByRole("button", { name: "Edit project" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Project name")).toHaveValue("Draft");
  await expect(dialog.getByLabel("Description (optional)")).toHaveValue("First words");

  // A refused save says why at the field and keeps the rest of what was typed.
  await dialog.getByLabel("Project name").fill("");
  await dialog.getByLabel("Description (optional)").fill("Better words");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByLabel("Project name")).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByLabel("Description (optional)")).toHaveValue("Better words");

  await dialog.getByLabel("Project name").fill("Final");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Final" })).toBeVisible();
  await expect(page.getByText("Better words").filter({ visible: true })).toBeVisible();

  // Opened again it has the saved values, and an emptied description is gone, not blank.
  await page.getByRole("button", { name: "Edit project" }).click();
  await expect(dialog.getByLabel("Project name")).toHaveValue("Final");
  await dialog.getByLabel("Description (optional)").fill("");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("No description.")).toBeVisible();

  // One long word wraps: on a phone neither page scrolls sideways, and the card cuts nothing off.
  const longName = "W".repeat(80);
  await page.getByRole("button", { name: "Edit project" }).click();
  await dialog.getByLabel("Project name").fill(longName);
  await dialog.getByLabel("Description (optional)").fill("w".repeat(200));
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: longName })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 700 });
  const sideways = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await sideways()).toBeLessThanOrEqual(0);
  const cutOff = await page
    .getByText("w".repeat(200))
    .filter({ visible: true })
    .evaluate((text) => text.scrollWidth - text.clientWidth);
  expect(cutOff).toBeLessThanOrEqual(0);
  await page.goto("/projects");
  await expect(projectList(page)).toContainText(longName);
  expect(await sideways()).toBeLessThanOrEqual(0);
});

test("members change only their own projects, and none once they're viewers", async ({
  page,
  browser,
}) => {
  const organization = `Own Co ${Date.now()}`;
  await signUpWithOrganization(
    page,
    { name: "Olive Owner", email: uniqueEmail("own") },
    organization,
  );
  await createProject(page, "Olive's");
  const member = { name: "Mel Member", email: uniqueEmail("mel") };
  await invite(page, member.email);
  const memberPage = await newPerson(browser);
  await acceptAsNewUser(memberPage, member, organization);

  await memberPage.goto("/projects");
  await projectList(memberPage)
    .getByRole("link", { name: /Olive's/ })
    .click();
  await expect(memberPage.getByRole("heading", { name: "Olive's" })).toBeVisible();
  await expect(memberPage.getByRole("button", { name: "Edit project" })).toHaveCount(0);
  await expect(memberPage.getByRole("button", { name: "Delete project" })).toHaveCount(0);

  await createProject(memberPage, "Mel's");
  await projectList(memberPage).getByRole("link", { name: /Mel's/ }).click();
  const dialog = memberPage.getByRole("dialog");
  await memberPage.getByRole("button", { name: "Edit project" }).click();
  await dialog.getByLabel("Project name").fill("Mel's plan");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(memberPage.getByRole("heading", { name: "Mel's plan" })).toBeVisible();
  await memberPage.getByRole("button", { name: "Edit project" }).click();

  // The owner makes them a viewer while the form is open: the action checks again and refuses.
  await page.goto("/settings/members");
  const saved = page.waitForResponse(/\/api\/auth\/organization\/update-member-role/);
  await page.getByLabel(`Role for ${member.name}`).selectOption("viewer");
  await page.getByRole("button", { name: "Change role" }).click();
  expect((await saved).ok()).toBe(true);
  await dialog.getByLabel("Project name").fill("Taken over");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(formError(memberPage)).toContainText("not allowed to change it");
  await memberPage.reload();
  await expect(memberPage.getByRole("heading", { name: "Mel's plan" })).toBeVisible();
  await expect(memberPage.getByRole("button", { name: "Edit project" })).toHaveCount(0);

  // The owner changes anyone's.
  await page.goto(memberPage.url());
  await page.getByRole("button", { name: "Edit project" }).click();
  await page.getByRole("dialog").getByLabel("Project name").fill("Olive's now");
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Olive's now" })).toBeVisible();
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

test("projects are searchable by name or description, within the organization", async ({
  page,
  browser,
}) => {
  const other = await newPerson(browser);
  await signUpWithOrganization(
    other,
    { name: "Nora Neighbor", email: uniqueEmail("neighbor") },
    `Neighbor Co ${Date.now()}`,
  );
  await createProject(other, "Robot next door");

  await signUpWithOrganization(
    page,
    { name: "Sia Searcher", email: uniqueEmail("search") },
    `Search Co ${Date.now()}`,
  );
  await createProject(page, "Warehouse robot");
  await expect(projectList(page)).toContainText("Warehouse robot");
  // One project needs no search.
  const search = page.getByLabel("Search projects");
  await expect(search).toHaveCount(0);
  await createProject(page, "Website", "100% new look");
  await expect(projectList(page).getByRole("listitem")).toHaveCount(2);

  await search.fill("ROBOT");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/projects\?q=ROBOT$/);
  await expect(projectList(page).getByRole("listitem")).toHaveCount(1);
  await expect(projectList(page)).toContainText("Warehouse robot");
  // The usage line counts every project, whatever the search.
  await expect(page.getByTestId("usage-projects")).toContainText("2 of 3");

  // "%" is the character, not a wildcard, and descriptions count too.
  await search.fill("%");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/projects\?q=%25$/);
  await expect(projectList(page).getByRole("listitem")).toHaveCount(1);
  await expect(projectList(page)).toContainText("Website");

  await search.fill("nothing-like-this");
  await search.press("Enter");
  await expect(page.getByText("No projects match “nothing-like-this”.")).toBeVisible();
  await page.getByRole("link", { name: "Clear search" }).click();
  await expect(projectList(page).getByRole("listitem")).toHaveCount(2);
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

  // Another tab stays on the project with its edit form open.
  const staleTab = await page.context().newPage();
  await staleTab.goto(projectUrl);
  await staleTab.getByRole("button", { name: "Edit project" }).click();

  // Same user, second organization: the project must not leak across the boundary.
  await page.getByRole("button", { name: "Switch organization" }).click();
  await page.getByRole("menuitem", { name: "Create organization" }).click();
  await createOrganization(page, "Org B");

  await page.goto("/projects");
  await expect(page.getByText("No projects yet")).toBeVisible();
  await page.goto(projectUrl);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByText("Secret plan").filter({ visible: true })).toHaveCount(0);
  // Nor can it be changed from there: the session now works in Org B.
  await staleTab.getByRole("dialog").getByLabel("Project name").fill("Leaked");
  await staleTab.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(formError(staleTab)).toContainText("Project not found");
  await staleTab.close();

  // Back in its own organization, it's there again.
  await page.getByRole("button", { name: "Switch organization" }).click();
  await page.getByRole("menuitem", { name: "Org A" }).click();
  await expect(page.getByRole("button", { name: "Switch organization" })).toHaveText(/Org A/);
  await page.goto(projectUrl);
  await expect(page.getByRole("heading", { name: "Secret plan" })).toBeVisible();
});
