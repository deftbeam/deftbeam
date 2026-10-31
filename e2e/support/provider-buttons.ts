import type { Browser } from "@playwright/test";

import { expect, newPerson } from "./fixtures";

export type ProviderButton = {
  name: string;
  host: string;
  clientId: string;
  id: string;
  /** More checks of the request the button sent, for providers with settings of their own. */
  check?: (requested: URL) => void;
};

/**
 * Checks that each provider's button sends the browser to that provider with the app's client
 * and callback. Real providers can't be signed in to from a test, so this stops at their door.
 */
export async function expectButtonsLeadToProviders(
  browser: Browser,
  baseURL: string | undefined,
  providers: ProviderButton[],
) {
  for (const provider of providers) {
    // A session (and IP) per provider: four sign-in starts from one IP in a few seconds would
    // trip Better Auth's rate limit.
    const page = await newPerson(browser);
    let requested: URL | undefined;
    // Stop at the provider's door: record the request instead of leaving for the real site.
    await page.route(`https://${provider.host}/**`, async (route) => {
      requested = new URL(route.request().url());
      await route.fulfill({ body: "stub" });
    });
    await page.goto("/sign-in");
    await page.getByRole("button", { name: `Continue with ${provider.name}` }).click();
    await expect.poll(() => requested?.host, { message: provider.name }).toBe(provider.host);

    expect(requested?.searchParams.get("client_id")).toBe(provider.clientId);
    expect(requested?.searchParams.get("redirect_uri")).toBe(
      `${baseURL}/api/auth/callback/${provider.id}`,
    );
    if (requested) provider.check?.(requested);
    await page.context().close();
  }
}
