import { describe, expect, it } from "vitest";

import { getPathname } from "../navigation";
import { localizedPath } from "../paths";
import { routing } from "../routing";

describe("localizedPath", () => {
  it("builds the same paths as next-intl, in every language", () => {
    for (const locale of routing.locales) {
      for (const href of ["/settings/billing", "/billing/local", "/"]) {
        expect(localizedPath(href, locale)).toBe(getPathname({ href, locale }));
      }
    }
  });
});
