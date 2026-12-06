import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FRESH_SIGN_IN_MS, setFirstPassword } from "../session";

const api = vi.hoisted(() => ({ getSession: vi.fn(), setPassword: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("../server", () => ({ auth: { api } }));

const now = new Date("2026-11-17T12:00:00Z");
const signedInAgo = (ms: number) => ({
  user: { id: "user-1" },
  session: { createdAt: new Date(now.getTime() - ms) },
});

describe("setFirstPassword", () => {
  beforeEach(() => {
    api.getSession.mockReset();
    api.setPassword.mockReset();
  });

  it("adds the password after a recent sign-in", async () => {
    api.getSession.mockResolvedValue(signedInAgo(60_000));
    await expect(setFirstPassword("a new password", now)).resolves.toBe("set");
    expect(api.setPassword).toHaveBeenCalledWith({
      body: { newPassword: "a new password" },
      headers: expect.any(Headers),
    });
  });

  it("asks to sign in again when the sign-in is older than a day", async () => {
    api.getSession.mockResolvedValue(signedInAgo(FRESH_SIGN_IN_MS + 1));
    await expect(setFirstPassword("a new password", now)).resolves.toBe("signInAgain");
    expect(api.setPassword).not.toHaveBeenCalled();
  });

  it("says so when the account already has a password", async () => {
    api.getSession.mockResolvedValue(signedInAgo(60_000));
    api.setPassword.mockRejectedValue(
      new APIError("BAD_REQUEST", { code: "PASSWORD_ALREADY_SET", message: "already set" }),
    );
    await expect(setFirstPassword("a new password", now)).resolves.toBe("alreadySet");
  });

  it("sends someone signed out to sign in", async () => {
    api.getSession.mockResolvedValue(null);
    await expect(setFirstPassword("a new password", now)).rejects.toThrow("redirect /sign-in");
  });
});
