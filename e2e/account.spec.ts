import {
  createOrganization,
  expect,
  formError,
  PASSWORD,
  signIn,
  signOut,
  signUpAndVerify,
  signUpWithOrganization,
  test,
  toastWith,
} from "./support/fixtures";
import { latestEmailLink, uniqueEmail } from "./support/outbox";

test("update the profile name", async ({ page }) => {
  await signUpWithOrganization(
    page,
    { name: "Old Name", email: uniqueEmail("profile") },
    "Profile Co",
  );

  await page.goto("/account");
  // Save is on only while the name differs from the saved one.
  const save = page.getByRole("button", { name: "Save profile" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Name", { exact: true }).fill("New Name");
  await expect(save).toBeEnabled();
  await save.click();
  await expect(toastWith(page, "Profile saved")).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByLabel("Name", { exact: true }).fill("  New Name ");
  await expect(save).toBeDisabled();

  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Welcome, New Name" })).toBeVisible();
});

test("a dropped connection leaves the form usable and doesn't pretend to sign out", async ({
  page,
}) => {
  await signUpWithOrganization(
    page,
    { name: "Bad Signal", email: uniqueEmail("offline") },
    "Offline Co",
  );
  await page.goto("/account");
  await page.getByLabel("Name", { exact: true }).fill("Good Signal");
  const save = page.getByRole("button", { name: "Save profile" });

  await page.route("**/api/auth/**", (route) => route.abort("internetdisconnected"));
  await save.click();
  await expect(formError(page)).toContainText("Couldn't reach the server");
  await expect(save).toBeEnabled();

  // Still signed in, so it stays on the page and says so.
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(toastWith(page, "Couldn't reach the server")).toBeVisible();
  await expect(page).toHaveURL(/\/account$/);

  await page.unroute("**/api/auth/**");
  await save.click();
  await expect(toastWith(page, "Profile saved")).toBeVisible();
});

test("change the password", async ({ page }) => {
  const email = uniqueEmail("chpw");
  await signUpWithOrganization(page, { name: "Pass Word", email }, "Password Co");
  const newPassword = "an entirely new password";

  await page.goto("/account");
  await page.getByLabel("Current password").fill("not my password");
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(formError(page)).toBeVisible();

  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(toastWith(page, "Password changed")).toBeVisible();

  await signOut(page);
  await signIn(page, email, newPassword);
  await expect(page).toHaveURL(/\/dashboard$/);
});

// The change replaces the session, and a new session starts in the organization joined last.
test("changing the password stays in the organization they were working in", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Stay Put", email: uniqueEmail("stay") }, "First Org");
  await page.goto("/organizations/new");
  await createOrganization(page, "Second Org");
  const switcher = page.getByRole("button", { name: "Switch organization" });
  await switcher.click();
  await page.getByRole("menuitem", { name: "First Org" }).click();
  await expect(switcher).toHaveText(/First Org/);

  await page.goto("/account");
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password", { exact: true }).fill("an entirely new password");
  await page.getByLabel("Confirm new password").fill("an entirely new password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(toastWith(page, "Password changed")).toBeVisible();

  await page.goto("/dashboard");
  await expect(switcher).toHaveText(/First Org/);
});

test("the only owner of an organization can't delete their account until it's handled", async ({
  page,
}) => {
  const email = uniqueEmail("delacct");
  await signUpWithOrganization(page, { name: "Leaving Soon", email }, "Solo Org");

  const deleteAccount = async () => {
    await page.goto("/account");
    await page.getByRole("button", { name: "Delete account" }).click();
    const dialog = page.getByRole("alertdialog");
    await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await dialog.getByLabel("Type delete my account to confirm").fill("delete my account");
    await dialog.getByRole("button", { name: "Delete my account" }).click();
    return dialog;
  };

  const dialog = await deleteAccount();
  await expect(dialog).toContainText("You're the only owner of Solo Org");

  // Delete the organization first (scheduled: it's going), then the account goes.
  await page.goto("/settings/organization");
  await page.getByRole("button", { name: "Delete organization" }).click();
  await page.getByLabel("Type Solo Org to confirm").fill("Solo Org");
  await page.getByRole("button", { name: "Delete in 30 days" }).click();
  await expect(page.getByText("Deletion scheduled")).toBeVisible();

  await deleteAccount();
  await expect(page).toHaveURL(/\/$/);

  await signIn(page, email);
  await expect(formError(page)).toBeVisible();
});

// Better Auth checks the password only when it's sent: without one, a sign-in within a day was enough.
test("deleting the account takes its password", async ({ page }) => {
  const email = uniqueEmail("delpass");
  await signUpAndVerify(page, { name: "Pat Password", email });
  await page.goto("/account");
  for (const data of [{}, { password: "" }]) {
    const response = await page.request.post("/api/auth/delete-user", {
      headers: { origin: new URL(page.url()).origin },
      data,
    });
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ code: "INVALID_PASSWORD" });
  }

  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  const password = dialog.getByLabel("Password", { exact: true });
  const confirm = dialog.getByRole("button", { name: "Delete my account" });
  await dialog.getByLabel("Type delete my account to confirm").fill("delete my account");
  await confirm.click();
  await expect(dialog.getByText("Enter your password")).toBeVisible();
  await expect(password).toHaveAttribute("aria-invalid", "true");
  await password.fill("not the password");
  await confirm.click();
  await expect(dialog).toContainText("That password isn't right");
  await password.fill(PASSWORD);
  await confirm.click();
  await expect(page).toHaveURL(/\/$/);

  await signIn(page, email);
  await expect(formError(page)).toBeVisible();
});

test("an account without a password is deleted from a recent sign-in", async ({ page }) => {
  const email = uniqueEmail("delmagic");
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Email me a sign-in link instead" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link", exact: true }).click();
  await page.goto(await latestEmailLink(email, /Your sign-in link/));
  await expect(page).toHaveURL(/\/organizations\/new/);

  await page.goto("/account");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByLabel("Password", { exact: true })).toHaveCount(0);
  await dialog.getByLabel("Type delete my account to confirm").fill("delete my account");
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("account settings are reachable without an organization", async ({ page }) => {
  await signUpAndVerify(page, { name: "No Org Yet", email: uniqueEmail("noorg") });
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Account settings" }).click();
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete account" })).toBeVisible();
});
