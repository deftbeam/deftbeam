import { describe, expect, it } from "vitest";

import { contains, escapeLike } from "../search";

describe("SQL LIKE search helpers", () => {
  it("escapes %, _ and backslashes literally", () => {
    expect(escapeLike("100%_done\\now")).toBe("100\\%\\_done\\\\now");
    expect(escapeLike("acme")).toBe("acme");
  });

  it("wraps escaped terms in %...% for contains()", () => {
    expect(contains("alice@example.com")).toBe("%alice@example.com%");
    expect(contains("50% off_today")).toBe("%50\\% off\\_today%");
  });
});
