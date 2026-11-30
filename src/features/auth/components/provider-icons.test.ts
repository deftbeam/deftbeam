import { LogInIcon } from "lucide-react";
import { describe, expect, it } from "vitest";

import { providerIcon } from "./provider-icons";

describe("providerIcon", () => {
  it("gives Google and GitHub their own marks", () => {
    expect(providerIcon("google")).not.toBe(LogInIcon);
    expect(providerIcon("github")).not.toBe(LogInIcon);
    expect(providerIcon("google")).not.toBe(providerIcon("github"));
  });

  it("falls back to a plain sign-in icon for a provider without one", () => {
    expect(providerIcon("someone-else")).toBe(LogInIcon);
  });
});
