import type { Page } from "@playwright/test";

import { expect, newPerson, signUpWithOrganization, test } from "./support/fixtures";
import { latestEmailLink, uniqueEmail } from "./support/outbox";
import { acceptAsNewUser, invite } from "./support/team";

// The data exports (docs/privacy-and-data.md): "Download my data" on /account gives the person's
// own data, and "Export organization data" on Settings > Organization gives the organization's,
// to its owners only. Nothing of anyone else's, and no secrets.

type ExportFile = {
  format: string;
  version: number;
  kind: string;
  sections: Record<string, Record<string, unknown>[]>;
};

/** Clicks the download link on a page and reads the file the browser saves. */
async function download(page: Page, path: string, link: string): Promise<ExportFile> {
  await page.goto(path);
  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: link }).click(),
  ]);
  expect(saved.suggestedFilename()).toMatch(/-\d{4}-\d{2}-\d{2}\.json$/);
  const stream = await saved.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as ExportFile;
}

const downloadMyData = (page: Page) => download(page, "/account", "Download my data");

async function createProject(page: Page, name: string) {
  await page.goto("/projects");
  await page.getByRole("button", { name: "New project" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Project name").fill(name);
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("list", { name: "Projects" })).toContainText(name);
}

test("a person downloads their own data, and nothing of anyone else's", async ({
  page,
  browser,
}) => {
  const ada = { name: "Ada Export", email: uniqueEmail("export-ada") };
  const organization = `Export Co ${Date.now()}`;
  await signUpWithOrganization(page, ada, organization);

  // Someone else, in an organization of their own.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  const bob = { name: "Bob Elsewhere", email: uniqueEmail("export-bob") };
  await signUpWithOrganization(other, bob, `Elsewhere ${Date.now()}`);
  await otherContext.close();

  const file = await downloadMyData(page);
  expect(file).toMatchObject({ version: 1, kind: "account" });
  expect(file.format).toMatch(/-export$/);
  expect(file.sections.profile).toEqual([
    expect.objectContaining({ name: ada.name, email: ada.email, emailVerified: true }),
  ]);
  expect(file.sections.signInMethods).toEqual([expect.objectContaining({ method: "credential" })]);
  expect(file.sections.memberships).toEqual([
    expect.objectContaining({ organization, role: "owner" }),
  ]);
  expect(file.sections.sessions?.length).toBeGreaterThan(0);

  const text = JSON.stringify(file);
  expect(text).not.toContain(bob.email);
  expect(text).not.toContain("Elsewhere");
  // No password hash or token of any kind.
  expect(text).not.toMatch(/"(password|token|accessToken|refreshToken|idToken)"/);
  expect(text).not.toMatch(/\$argon2|\$scrypt|\$2[aby]\$/);
});

test("the download needs a signed-in person", async ({ request }) => {
  const response = await request.get("/api/account/export");
  expect(response.status()).toBe(401);
});

test("an owner exports the organization, and the other owner is told", async ({
  page,
  browser,
}) => {
  const run = Date.now();
  const organization = `Export Org ${run}`;
  const olive = { name: "Olive Exporter", email: uniqueEmail("export-owner") };
  await signUpWithOrganization(page, olive, organization);
  await createProject(page, `Roadmap ${run}`);

  const ivy = { name: "Ivy Coowner", email: uniqueEmail("export-ivy") };
  await invite(page, ivy.email);
  const ivyPage = await newPerson(browser);
  await acceptAsNewUser(ivyPage, ivy, organization);

  // A member has no button, and the route doesn't admit there's anything to export.
  await ivyPage.goto("/settings/organization");
  await expect(ivyPage.getByRole("link", { name: "Export organization data" })).toHaveCount(0);
  expect((await ivyPage.request.get("/api/organizations/export")).status()).toBe(404);

  const pending = uniqueEmail("export-pending");
  await invite(page, pending);

  // Another organization, with a project of its own.
  const stranger = await newPerson(browser);
  await signUpWithOrganization(
    stranger,
    { name: "Sam Stranger", email: uniqueEmail("export-sam") },
    `Elsewhere Org ${run}`,
  );
  await createProject(stranger, `Hidden ${run}`);

  // Ivy becomes an owner, so she's the one told.
  await page.goto("/settings/members");
  const roleSaved = page.waitForResponse(/\/api\/auth\/organization\/update-member-role/);
  await page.getByLabel(`Role for ${ivy.name}`).selectOption({ label: "Owner" });
  await page.getByRole("button", { name: "Change role" }).click();
  expect((await roleSaved).ok()).toBe(true);

  const exportedAt = new Date();
  const file = await download(page, "/settings/organization", "Export organization data");
  expect(file).toMatchObject({ version: 1, kind: "organization" });
  expect(file.sections.organization).toEqual([expect.objectContaining({ name: organization })]);
  expect(file.sections.members).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ email: olive.email, role: "owner" }),
      expect.objectContaining({ email: ivy.email, role: "owner" }),
    ]),
  );
  expect(file.sections.invitations).toEqual([expect.objectContaining({ email: pending })]);
  expect(file.sections.projects).toEqual([
    expect.objectContaining({ name: `Roadmap ${run}`, createdBy: olive.email }),
  ]);

  const text = JSON.stringify(file);
  expect(text).not.toContain(`Hidden ${run}`);
  expect(text).not.toContain("Elsewhere Org");
  expect(text).not.toMatch(/"(password|token|accessToken|refreshToken|idToken)"/);
  expect(text).not.toMatch(/\$argon2|\$scrypt|\$2[aby]\$/);

  // The other owner gets the essential notice; the one who exported doesn't.
  expect(
    await latestEmailLink(
      ivy.email,
      new RegExp(`Olive Exporter exported ${organization}`),
      exportedAt,
    ),
  ).toMatch(/\/open\?to=%2Fsettings%2Forganization$/);
});

test("the organization export needs a signed-in person", async ({ request }) => {
  const response = await request.get("/api/organizations/export");
  expect(response.status()).toBe(401);
});
