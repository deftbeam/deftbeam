import { expect, formError, test } from "./support/fixtures";
import { expectButtonsLeadToProviders } from "./support/provider-buttons";

// Google and GitHub can't be signed in to from a test, so these check that each button sends the
// browser to the right provider with the app's settings.

test("each provider's button leads to that provider with the app's client and callback", async ({
  browser,
  baseURL,
}) => {
  await expectButtonsLeadToProviders(browser, baseURL, [
    { name: "Google", host: "accounts.google.com", clientId: "e2e-google", id: "google" },
    { name: "GitHub", host: "github.com", clientId: "e2e-github", id: "github" },
  ]);
});

test("canceling at the provider comes back to the form, which says so", async ({ page }) => {
  // The provider's "Cancel" leads back to the app's callback with the state it was given.
  let callback = "";
  await page.route("https://accounts.google.com/**", async (route) => {
    const requested = new URL(route.request().url()).searchParams;
    callback = `${requested.get("redirect_uri")}?error=access_denied&state=${requested.get("state")}`;
    await route.fulfill({ body: "stub" });
  });
  await page.goto("/sign-in?callbackUrl=%2Fprojects");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  // Arrived, not only requested: leaving earlier would interrupt the navigation to the provider.
  await page.waitForURL("https://accounts.google.com/**");
  await page.goto(callback);

  await expect(page).toHaveURL(/\/sign-in\?callbackUrl=%2Fprojects&error=access_denied/);
  await expect(formError(page)).toContainText("canceled or didn't go through");
});

test("a provider sign-in that lost its state still ends on the form", async ({ page }) => {
  await page.goto("/api/auth/callback/google?code=x");
  await expect(page).toHaveURL(/\/sign-in\?error=/);
  await expect(formError(page)).toContainText("canceled or didn't go through");
});
