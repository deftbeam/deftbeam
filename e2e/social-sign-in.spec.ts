import { test } from "./support/fixtures";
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
