import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { createUnsubscribeToken, readUnsubscribeToken } from "../unsubscribe";

const SECRET = "a".repeat(32);

describe("unsubscribe tokens", () => {
  it("name the person and type they were made for", () => {
    const token = createUnsubscribeToken(SECRET, "user-1", "invitationAccepted");
    expect(readUnsubscribeToken(SECRET, token)).toEqual({
      userId: "user-1",
      type: "invitationAccepted",
    });
  });

  it("only work with the secret they were signed with", () => {
    const token = createUnsubscribeToken(SECRET, "user-1", "invitationAccepted");
    expect(readUnsubscribeToken("b".repeat(32), token)).toBeNull();
  });

  it("refuse a changed payload or signature", () => {
    const token = createUnsubscribeToken(SECRET, "user-1", "invitationAccepted");
    const [, signature] = token.split(".");
    const otherUser = Buffer.from(JSON.stringify({ u: "user-2", t: "invitationAccepted" }));
    expect(readUnsubscribeToken(SECRET, `${otherUser.toString("base64url")}.${signature}`)).toBe(
      null,
    );
    expect(readUnsubscribeToken(SECRET, `${token.slice(0, -2)}xx`)).toBeNull();
  });

  it("refuse malformed input and unknown types", () => {
    for (const token of [undefined, 42, "", "abc", "a.b.c", `${"x".repeat(10)}.`]) {
      expect(readUnsubscribeToken(SECRET, token)).toBeNull();
    }
    // Signed correctly, but for a type that doesn't exist.
    const payload = Buffer.from(JSON.stringify({ u: "user-1", t: "nope" })).toString("base64url");
    const signature = createHmac("sha256", SECRET)
      .update(`unsubscribe:${payload}`)
      .digest("base64url");
    expect(readUnsubscribeToken(SECRET, `${payload}.${signature}`)).toBeNull();
  });
});
