import { expect, signUpWithOrganization, test } from "./support/fixtures";
import { uniqueEmail } from "./support/outbox";

test("the dashboard summarizes the organization", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Dash Board", email: uniqueEmail("dash") }, "Dash Co");
  const overview = page.getByRole("region", { name: "Overview" });
  await expect(overview).toContainText("Free");
  await expect(overview).toContainText("1 of 3");
  await expect(overview).toContainText("0 of 3");
});

test("the sidebar navigates and highlights the current section", async ({ page }) => {
  await signUpWithOrganization(page, { name: "Nav User", email: uniqueEmail("nav") }, "Nav Co");
  const nav = page.getByRole("list", { name: "Main navigation" });

  await nav.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(nav.getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings\/organization$/);
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
});

test("on a phone the sidebar opens as an overlay and closes after navigating", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUpWithOrganization(
    page,
    { name: "Phone User", email: uniqueEmail("phone") },
    "Phone Co",
  );

  const nav = page.getByRole("list", { name: "Main navigation" });
  await expect(nav).toBeHidden();
  await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect(nav).toBeVisible();

  await nav.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(nav).toBeHidden();
});
