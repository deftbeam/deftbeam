import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// An error in a page is caught by the nearest error.tsx above it, which replaces everything
// below that boundary. A route group without its own boundary loses its layout too (header,
// sidebar, the account menu that signs out), and the person is left with a bare page whose only
// button retries what just failed. So every group with a layout keeps it, and every boundary
// offers a way out.

const LOCALE = join(process.cwd(), "src", "app", "[locale]");
const groups = readdirSync(LOCALE, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(LOCALE, entry.name, "layout.tsx")))
  .map((entry) => entry.name);
const boundaries = [
  join(LOCALE, "error.tsx"),
  ...groups.map((group) => join(LOCALE, group, "error.tsx")).filter(existsSync),
];

describe("error boundaries", () => {
  it("finds the route groups", () => {
    expect(groups).toEqual(expect.arrayContaining(["(app)", "(auth)", "(marketing)", "(setup)"]));
  });

  it.each(groups)("%s has its own, so a failed page keeps its layout", (group) => {
    expect(existsSync(join(LOCALE, group, "error.tsx"))).toBe(true);
  });

  it.each(boundaries)("%s shows the error panel, which leads out as well as retrying", (file) => {
    // ErrorPanel renders "Try again" and a full-load link out (src/components/error-panel.tsx).
    expect(readFileSync(file, "utf8")).toMatch(/<ErrorPanel\b/);
  });

  it("has the panel offer a full-load link out beside trying again", () => {
    const panel = readFileSync(join(process.cwd(), "src", "components", "error-panel.tsx"), "utf8");
    expect(panel).toMatch(/onClick=\{\(\) => retry\(\)\}/);
    // A plain <a>, not next-intl's Link: a client navigation would keep the failed page's state.
    expect(panel).toMatch(/<a\s+href=\{localizedPath\(/);
  });

  it("leads signed-in areas to the dashboard and the rest home", () => {
    for (const group of ["(app)", "(setup)"]) {
      expect(readFileSync(join(LOCALE, group, "error.tsx"), "utf8")).toMatch(/exit="dashboard"/);
    }
  });

  it("gives the page shown when the root layout fails a way out too", () => {
    const source = readFileSync(join(process.cwd(), "src", "app", "global-error.tsx"), "utf8");
    expect(source).toMatch(/<a\s+href="\/"/);
  });
});
