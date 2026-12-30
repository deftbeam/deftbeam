import type { Page } from "@playwright/test";
import postgres from "postgres";

import { site } from "../src/config/site";
import {
  createOrganization,
  expect,
  formError,
  formMessage,
  PASSWORD,
  signIn,
  signOut,
  signUp,
  signUpAndVerify,
  signUpWithOrganization,
  test,
} from "./support/fixtures";
import { hasEmail, latestEmailLink, uniqueEmail } from "./support/outbox";

test("sign up, verify email, sign out, sign back in", async ({ page }) => {
  const user = { name: "Ada Lovelace", email: uniqueEmail("signup") };

  await signUpAndVerify(page, user);
  await expect.poll(() => hasEmail(user.email, `Welcome to ${site.name}`)).toBe(true);
  await createOrganization(page, "Analytical Engines");
  await expect(page.getByRole("heading", { name: "Welcome, Ada Lovelace" })).toBeVisible();

  await signOut(page);

  // A signed-out visit to a protected page lands on sign-in and comes back afterwards, in the
  // organization the user was last in.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fdashboard$/);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Welcome, Ada Lovelace" })).toBeVisible();
  await expect(page.getByText("Analytical Engines", { exact: true }).first()).toBeVisible();
});

test("an unverified account cannot sign in and gets a fresh link", async ({ page }) => {
  const user = { name: "Unverified", email: uniqueEmail("unverified") };
  await signUp(page, user);
  const since = new Date();

  await signIn(page, user.email);
  await expect(formMessage(page)).toContainText("Confirm your email first");
  await expect(page).toHaveURL(/\/sign-in/);
  await latestEmailLink(user.email, /Confirm your email/, since);
});

test("signing up again with a registered address emails the owner", async ({ page }) => {
  const user = { name: "Signed Up Twice", email: uniqueEmail("twice") };
  await signUp(page, user);
  const since = new Date();

  // The second attempt shows the same "check your inbox" as a new sign-up (signUp checks it),
  // so the form doesn't reveal that the account exists.
  await signUp(page, user);
  expect(await latestEmailLink(user.email, /You already have an account/, since)).toMatch(
    /\/sign-in$/,
  );
});

test("a wrong password shows an error", async ({ page }) => {
  const user = { name: "Grace Hopper", email: uniqueEmail("wrongpw") };
  await signUpWithOrganization(page, user, "Compilers Inc");
  await signOut(page);

  await signIn(page, user.email, "not the password");
  await expect(formError(page)).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in/);
});

test("signing in on a dropped connection says so, and works once it's back", async ({ page }) => {
  const user = { name: "Bad Signal", email: uniqueEmail("signal") };
  await signUpWithOrganization(page, user, "Signal Co");
  await signOut(page);

  await page.route("**/api/auth/**", (route) => route.abort("internetdisconnected"));
  // The provider first, while no error shows yet that this one could be mistaken for.
  const google = page.getByRole("button", { name: "Continue with Google" });
  await google.click();
  await expect(formError(page)).toContainText("Couldn't reach the server");
  await expect(google).toBeEnabled();
  // Opens the page afresh, without that error.
  await signIn(page, user.email);
  await expect(formError(page)).toContainText("Couldn't reach the server");

  await page.unroute("**/api/auth/**");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("forgot password resets it and the old one stops working", async ({ page }) => {
  const user = { name: "Reset Me", email: uniqueEmail("reset") };
  await signUpWithOrganization(page, user, "Reset Co");
  await signOut(page);

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(user.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(formMessage(page)).toContainText("If an account exists");

  await page.goto(await latestEmailLink(user.email, /Reset your password/));
  await expect(page).toHaveURL(/\/reset-password\?token=/);
  const newPassword = "a brand new password";
  await page.getByLabel("New password", { exact: true }).fill(newPassword);
  await page.getByLabel("Confirm new password").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();

  await expect(page).toHaveURL(/\/sign-in\?reset=success$/);
  await expect(formMessage(page)).toContainText("Password updated");

  await signIn(page, user.email, PASSWORD);
  await expect(formError(page)).toBeVisible();

  await signIn(page, user.email, newPassword);
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("forgot password does not reveal whether an account exists", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(uniqueEmail("nobody"));
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(formMessage(page)).toContainText("If an account exists");
});

test("an invalid reset link offers a new one", async ({ page }) => {
  await page.goto("/reset-password?error=INVALID_TOKEN");
  await expect(formError(page)).toContainText("invalid or has expired");
  await expect(page.getByRole("link", { name: "Request a new link" })).toBeVisible();
});

test("an expired email link explains itself on the sign-in form and keeps the destination", async ({
  page,
}) => {
  for (const link of ["magic-link/verify", "verify-email"]) {
    await page.goto(`/api/auth/${link}?token=not-a-token&callbackURL=%2Fprojects`);
    await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fprojects&error=INVALID_TOKEN$/);
    await expect(formError(page)).toContainText("expired or was already used");
  }
});

test("a sign-in link used twice says so, also for a public page and with an old session cookie", async ({
  page,
  baseURL,
}) => {
  const email = uniqueEmail("magic-twice");
  await page.goto("/sign-in?callbackUrl=%2Fpricing");
  await page.getByRole("button", { name: "Email me a sign-in link instead" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link", exact: true }).click();
  await expect(formMessage(page)).toContainText("Check your inbox");
  const link = await latestEmailLink(email, /Your sign-in link/);
  await page.goto(link);
  await expect(page).toHaveURL(/\/pricing$/);

  // Someone still signed in goes on to the page.
  await page.goto(link);
  await expect(page).toHaveURL(/\/pricing$/);

  const session = (await page.context().cookies()).find(({ name }) =>
    name.endsWith("session_token"),
  )!;
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fpricing&error=INVALID_TOKEN$/);
  await expect(formError(page)).toContainText("expired or was already used");

  // The browser still has the cookie of a session that ended.
  await page.context().addCookies([{ name: session.name, value: "ended.session", url: baseURL! }]);
  await page.goto(link);
  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fpricing&error=INVALID_TOKEN$/);
  await expect(formError(page)).toContainText("expired or was already used");
});

test("magic link signs in a new user", async ({ page }) => {
  const email = uniqueEmail("magic");
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Email me a sign-in link instead" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link", exact: true }).click();
  await expect(formMessage(page)).toContainText("Check your inbox");

  await page.goto(await latestEmailLink(email, /Your sign-in link/));
  await expect(page).toHaveURL(/\/organizations\/new$/);
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
  await expect.poll(() => hasEmail(email, `Welcome to ${site.name}`)).toBe(true);
});

/** Signs in or up by email link, from the sign-in page, with the link just sent (not an older one). */
async function signInWithLink(page: Page, email: string) {
  const since = new Date();
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Email me a sign-in link instead" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link", exact: true }).click();
  await expect(formMessage(page)).toContainText("Check your inbox");
  await page.goto(await latestEmailLink(email, /Your sign-in link/, since));
}

test("magic link signs a returning user back in", async ({ page }) => {
  const email = uniqueEmail("magic-again");
  await signInWithLink(page, email);
  await expect(page).toHaveURL(/\/organizations\/new$/);
  await signOut(page);

  await signInWithLink(page, email);
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();
});

test("someone who signed up by link sets a password and signs in with it", async ({ page }) => {
  const email = uniqueEmail("set-password");
  await signInWithLink(page, email);
  await expect(page).toHaveURL(/\/organizations\/new$/);

  // The account page offers to add a password instead of a form asking for the current one.
  await page.goto("/account");
  const card = page.locator("#password");
  await expect(card).toContainText("Add a password");
  await expect(card.getByLabel("Current password")).toHaveCount(0);

  await card.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await card.getByLabel("Confirm new password").fill("something else");
  await card.getByRole("button", { name: "Set password" }).click();
  await expect(card).toContainText("Passwords don't match");
  // A mismatch keeps what was typed, so only the confirmation needs fixing.
  await expect(card.getByLabel("New password", { exact: true })).toHaveValue(PASSWORD);

  await card.getByLabel("Confirm new password").fill(PASSWORD);
  await card.getByRole("button", { name: "Set password" }).click();
  await expect(page).toHaveURL(/\/account\?password=set/);
  await expect(card).toContainText("Your password is set.");
  await expect(card.getByLabel("Current password")).toBeVisible();

  await signOut(page);
  await signIn(page, email, PASSWORD);
  await expect(page.getByRole("button", { name: "Account menu" })).toBeVisible();

  // The owner hears of it. If it wasn't them, the email's link replaces the password and signs out
  // every device, this one too.
  await page.goto(await latestEmailLink(email, "A password was added to your account"));
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.goto(await latestEmailLink(email, /Reset your password/));
  await page.getByLabel("New password", { exact: true }).fill("only the owner knows");
  await page.getByLabel("Confirm new password").fill("only the owner knows");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(formMessage(page)).toContainText("Password updated");
  await signIn(page, email, PASSWORD);
  await expect(formError(page)).toBeVisible();
});

test("a sign-in from a while ago can't add a password", async ({ page }) => {
  const email = uniqueEmail("old-sign-in");
  await signInWithLink(page, email);
  await expect(page).toHaveURL(/\/organizations\/new$/);
  await page.goto("/account");
  const card = page.locator("#password");
  await card.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await card.getByLabel("Confirm new password").fill(PASSWORD);

  const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
  try {
    await sql`
      update session set created_at = created_at - interval '16 minutes'
      where user_id = (select id from "user" where email = ${email})`;
  } finally {
    await sql.end();
  }

  // In a tab left open, the server refuses; opened now, the page says so before anything is typed.
  await card.getByRole("button", { name: "Set password" }).click();
  await expect(card).toContainText("sign in again");
  await page.reload();
  await expect(card).toContainText("sign in again");
  await expect(card.getByLabel("New password", { exact: true })).toHaveCount(0);
  expect(await hasEmail(email, "A password was added to your account")).toBe(false);
});

test("a wrong password says how someone without one gets in", async ({ page }) => {
  const email = uniqueEmail("no-password");
  await signInWithLink(page, email);
  await expect(page).toHaveURL(/\/organizations\/new$/);
  await signOut(page);

  await signIn(page, email, "a guessed password");
  await expect(formError(page)).toContainText("If you signed up with a sign-in link");
});

test("coming back to sign-up after signing up shows the form again, not the last address", async ({
  page,
}) => {
  const user = { name: "Signs Up Twice Over", email: uniqueEmail("backagain") };
  await signUp(page, user);

  // Next.js keeps the page mounted while it's hidden: leaving by a link and coming back with the
  // browser's back button (the owner's report) used to show "Check your inbox" for this address.
  await page.getByRole("link", { name: site.name, exact: true }).first().click();
  await expect(page).not.toHaveURL(/\/sign-up/);
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-up$/);
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(page.getByText(user.email)).toHaveCount(0);
});
