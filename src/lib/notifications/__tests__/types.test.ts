import { describe, expect, it } from "vitest";

import { channelsFor, isNotificationType, NOTIFICATION_TYPES } from "../types";

describe("channelsFor", () => {
  it("uses the type's defaults until the person saves a choice", () => {
    expect(channelsFor("invitationAccepted")).toEqual({ inApp: true, email: true });
    expect(channelsFor("memberRemoved", null)).toEqual({ inApp: true, email: false });
  });

  it("uses what the person saved for types that can be turned off", () => {
    expect(channelsFor("invitationAccepted", { inApp: false, email: false })).toEqual({
      inApp: false,
      email: false,
    });
    expect(channelsFor("memberRemoved", { inApp: true, email: true })).toEqual({
      inApp: true,
      email: true,
    });
  });

  it("ignores saved choices for essential types", () => {
    expect(NOTIFICATION_TYPES.paymentFailed.essential).toBe(true);
    expect(channelsFor("paymentFailed", { inApp: false, email: false })).toEqual({
      inApp: true,
      email: true,
    });
  });
});

describe("isNotificationType", () => {
  it("accepts listed types only", () => {
    expect(isNotificationType("paymentFailed")).toBe(true);
    expect(isNotificationType("nope")).toBe(false);
    expect(isNotificationType("toString")).toBe(false);
    expect(isNotificationType(undefined)).toBe(false);
  });
});
