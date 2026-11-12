import type { Page } from "@playwright/test";

import { expect, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

// "Download my data" on /account (docs/privacy-and-data.md): the person's own data, nothing of
// anyone else's, and no secrets.

type AccountExport = {
  format: string;
  version: number;
  kind: string;
  sections: Record<string, Record<string, unknown>[]>;
};

/** Clicks the download on /account and reads the file the browser saves. */
async function downloadMyData(page: Page): Promise<AccountExport> {
  await page.goto("/account");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download my data" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/-account-\d{4}-\d{2}-\d{2}\.json$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as AccountExport;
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
