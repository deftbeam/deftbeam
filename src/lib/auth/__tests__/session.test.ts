import { APIError } from "better-auth/api";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getSession, setFirstPassword, signedInRecently } from "../session";

const api = vi.hoisted(() => ({ getSession: vi.fn(), setPassword: vi.fn() }));
const mayOpenOrganization = vi.hoisted(() => vi.fn());
const queueEmail = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("../server", () => ({ auth: { api } }));
vi.mock("../extensions", () => ({ authExtensions: [{}, { mayOpenOrganization }] }));
vi.mock("../extension", () => ({
  queueEmail,
  appUrl: (href: string, locale: string) => `http://localhost:3000/${locale}${href}`,
}));

const now = new Date("2026-11-17T12:00:00Z");
const MINUTE_MS = 60 * 1000;
const signedInAgo = (ms: number) => ({
  user: { id: "user-1", email: "ada@example.com", locale: "zh" },
  session: { createdAt: new Date(now.getTime() - ms) },
});

describe("getSession", () => {
  const session = {
    user: { id: "user-1" },
    session: { id: "session-1", activeOrganizationId: "org-1" },
  };

  beforeEach(() => {
    api.getSession.mockReset().mockResolvedValue(session);
    mayOpenOrganization.mockReset();
  });

  it("keeps the active organization while every auth module allows it", async () => {
    mayOpenOrganization.mockResolvedValue(true);
    expect(await getSession()).toEqual(session);
    expect(mayOpenOrganization).toHaveBeenCalledWith(session, "org-1");
  });

  it("has no active organization when a module refuses it, and stays signed in", async () => {
    mayOpenOrganization.mockResolvedValue(false);
    expect(await getSession()).toEqual({
      user: { id: "user-1" },
      session: { id: "session-1", activeOrganizationId: null },
    });
  });

  it("asks nothing about someone signed out or without an organization", async () => {
    for (const none of [null, { ...session, session: { id: "s", activeOrganizationId: null } }]) {
      api.getSession.mockResolvedValue(none);
      expect(await getSession()).toEqual(none);
    }
    expect(mayOpenOrganization).not.toHaveBeenCalled();
  });
});

describe("signedInRecently", () => {
  it("is true for fifteen minutes after signing in", async () => {
    api.getSession.mockResolvedValue(signedInAgo(15 * MINUTE_MS));
    expect(await signedInRecently(now)).toBe(true);
    api.getSession.mockResolvedValue(signedInAgo(15 * MINUTE_MS + 1));
    expect(await signedInRecently(now)).toBe(false);
  });

  it("is false for someone signed out", async () => {
    api.getSession.mockResolvedValue(null);
    expect(await signedInRecently(now)).toBe(false);
  });
});

describe("setFirstPassword", () => {
  beforeEach(() => {
    api.getSession.mockReset();
    api.setPassword.mockReset();
    queueEmail.mockReset();
  });

  it("adds the password after a recent sign-in", async () => {
    api.getSession.mockResolvedValue(signedInAgo(60_000));
    await expect(setFirstPassword("a new password", now)).resolves.toBe("set");
    expect(api.setPassword).toHaveBeenCalledWith({
      body: { newPassword: "a new password" },
      headers: expect.any(Headers),
    });
  });

  it("tells the owner by email, in their language, how to undo it", async () => {
    api.getSession.mockResolvedValue(signedInAgo(MINUTE_MS));
    await setFirstPassword("a new password", now);
    expect(queueEmail).toHaveBeenCalledTimes(1);
    const [email] = queueEmail.mock.calls[0]!;
    expect(email).toMatchObject({ to: "ada@example.com", subject: "你的账户已添加密码" });
    expect(email.react.props.actionUrl).toBe("http://localhost:3000/zh/forgot-password");
  });

  // A password gives a new session, which would pass every check that asks for a recent sign-in.
  it("asks to sign in again when the sign-in is older than fifteen minutes", async () => {
    api.getSession.mockResolvedValue(signedInAgo(15 * MINUTE_MS + 1));
    await expect(setFirstPassword("a new password", now)).resolves.toBe("signInAgain");
    expect(api.setPassword).not.toHaveBeenCalled();
    expect(queueEmail).not.toHaveBeenCalled();
  });

  it("says so when the account already has a password", async () => {
    api.getSession.mockResolvedValue(signedInAgo(60_000));
    api.setPassword.mockRejectedValue(
      new APIError("BAD_REQUEST", { code: "PASSWORD_ALREADY_SET", message: "already set" }),
    );
    await expect(setFirstPassword("a new password", now)).resolves.toBe("alreadySet");
    expect(queueEmail).not.toHaveBeenCalled();
  });

  it("says nothing by email when adding it failed", async () => {
    api.getSession.mockResolvedValue(signedInAgo(MINUTE_MS));
    api.setPassword.mockRejectedValue(new Error("the database is down"));
    await expect(setFirstPassword("a new password", now)).rejects.toThrow("the database is down");
    expect(queueEmail).not.toHaveBeenCalled();
  });

  it("sends someone signed out to sign in", async () => {
    api.getSession.mockResolvedValue(null);
    await expect(setFirstPassword("a new password", now)).rejects.toThrow("redirect /sign-in");
  });
});
