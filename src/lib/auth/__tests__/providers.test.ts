import { beforeEach, describe, expect, it, vi } from "vitest";

const env: Record<string, string | undefined> = {};
vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env }));
// One auth module adding a built-in provider and one registered by a plugin.
vi.mock("../extensions", () => ({
  authExtensions: [
    {
      socialProviders: () => [
        { id: "example", label: "Example", clientId: env.E_ID, clientSecret: env.E_SECRET },
        {
          id: "sso",
          label: "SSO",
          clientId: env.O_ID,
          clientSecret: env.O_SECRET,
          viaPlugin: true,
        },
      ],
    },
    {},
  ],
}));

const { builtInSocialProviders, socialButtons } = await import("../providers");
const { authExtensions } = await import("../extensions");

describe("sign-in providers", () => {
  beforeEach(() => {
    for (const key of Object.keys(env)) delete env[key];
  });

  it("offers no provider buttons until credentials are set", async () => {
    expect(await socialButtons()).toEqual([]);
    expect(builtInSocialProviders(authExtensions)).toEqual({});
  });

  it("enables each provider whose credentials are both set, modules' providers last", async () => {
    Object.assign(env, {
      O_ID: "o",
      O_SECRET: "o",
      E_ID: "e",
      E_SECRET: "e",
      // Half-configured: stays off (the env schema also refuses to start like this).
      GITHUB_CLIENT_ID: "only-half",
      GOOGLE_CLIENT_ID: "g",
      GOOGLE_CLIENT_SECRET: "g",
    });
    expect(await socialButtons()).toEqual([
      { id: "google", label: "Google" },
      { id: "example", label: "Example" },
      { id: "sso", label: "SSO" },
    ]);
  });

  it("leaves providers registered by a plugin out of Better Auth's built-in ones", () => {
    Object.assign(env, {
      O_ID: "o",
      O_SECRET: "o",
      GITHUB_CLIENT_ID: "h",
      GITHUB_CLIENT_SECRET: "s",
    });
    expect(builtInSocialProviders(authExtensions)).toEqual({
      github: { clientId: "h", clientSecret: "s" },
    });
  });
});
