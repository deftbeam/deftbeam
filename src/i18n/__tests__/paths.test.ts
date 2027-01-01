import { describe, expect, it } from "vitest";

import { getPathname } from "../navigation";
import { localizedPath } from "../paths";
import { routing } from "../routing";

describe("localizedPath", () => {
  it("builds the same paths as next-intl, in every language", () => {
    for (const locale of routing.locales) {
      for (const href of [
        "/settings/billing",
        "/billing/local",
        "/",
        "/organizations/org-1/open?to=%2Fprojects%3Fpage%3D2%23top",
      ]) {
        expect(localizedPath(href, locale)).toBe(getPathname({ href, locale }));
      }
    }
  });
});
