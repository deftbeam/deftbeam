import { LogInIcon } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

// The real list brings in each feature's sign-in pieces, some of which import server-only code a
// unit test can't load; one stand-in extension is all this needs.
vi.mock("../../sign-in-extensions", () => ({
  signInExtensions: [{ providerIcons: { extra: () => null } }],
}));

const { providerIcon } = await import("../provider-icons");

describe("providerIcon", () => {
  it("gives Google and GitHub their own marks", () => {
    expect(providerIcon("google")).not.toBe(LogInIcon);
    expect(providerIcon("github")).not.toBe(LogInIcon);
    expect(providerIcon("google")).not.toBe(providerIcon("github"));
  });

  it("takes a feature's mark for a provider it adds", () => {
    expect(providerIcon("extra")).not.toBe(LogInIcon);
  });

  it("falls back to a plain sign-in icon for a provider without one", () => {
    expect(providerIcon("someone-else")).toBe(LogInIcon);
  });
});
