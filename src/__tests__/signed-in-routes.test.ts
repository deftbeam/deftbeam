import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import { NAV } from "@/config/navigation";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

import robots from "../app/robots";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));

// Adding a signed-in page means updating two lists by hand: SIGNED_IN_ROUTES in src/lib/routes.ts
// (the proxy sends signed-out visitors to sign-in, and robots.txt keeps crawlers out) and, for
// pages in (app), the sidebar. These tests read the route folders and fail when a list misses a
// route, or still lists a route that's gone.

function routeFolders(group: string): string[] {
  const folder = path.join("src/app/[locale]", group);
  // (admin) belongs to a module, which a copy of the app may leave out.
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !/^[(_[]/.test(entry.name))
    .map((entry) => entry.name);
}

// Pages under (app) that deliberately have no sidebar entry (an onboarding step, say).
const NOT_IN_SIDEBAR: string[] = [
  "inbox", // the public demo's, linked from its banner
  "notifications", // linked from the bell in the top bar
];

const appRoutes = routeFolders("(app)");
const signedInRoutes = [
  ...appRoutes,
  ...routeFolders("(setup)"),
  ...routeFolders("(admin)"),
  "billing",
].sort();

describe("signed-in routes", () => {
  it("finds the routes", () => {
    expect(signedInRoutes).toEqual(expect.arrayContaining(["dashboard", "settings", "account"]));
  });

  it("are all in SIGNED_IN_ROUTES, which lists nothing else", () => {
    expect([...SIGNED_IN_ROUTES].sort()).toEqual(signedInRoutes);
  });

  it("are disallowed in robots.txt in every language", () => {
    const rules = robots().rules;
    const disallow = [(Array.isArray(rules) ? rules[0] : rules).disallow ?? []].flat();
    for (const route of signedInRoutes) {
      expect(disallow).toContain(`/${route}`);
      expect(disallow).toContain(`/zh/${route}`);
    }
  });

  it("have a sidebar entry when they're in (app)", () => {
    const linked = NAV.map((item) => (item.section ?? item.href).split("/")[1]);
    const expected = appRoutes.filter((route) => !NOT_IN_SIDEBAR.includes(route));
    expect(linked.sort()).toEqual(expected.sort());
  });
});
