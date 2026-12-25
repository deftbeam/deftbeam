import { afterEach, describe, expect, it } from "vitest";

import {
  channelsFor,
  isNotificationType,
  NOTIFICATION_TYPES,
  notificationHref,
  type NotificationTypeDefinition,
} from "../types";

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

describe("notificationHref", () => {
  it("opens the type's page", () => {
    expect(notificationHref("invitationAccepted", { name: "Ada" })).toBe("/settings/members");
  });

  describe("with a link built from the data", () => {
    const definition: NotificationTypeDefinition = NOTIFICATION_TYPES.memberRemoved;
    const { href } = definition;
    afterEach(() => {
      definition.href = href;
    });

    it("opens the record's own page", () => {
      definition.href = ({ projectId }) =>
        projectId ? `/projects/${encodeURIComponent(projectId)}` : "/projects";
      expect(notificationHref("memberRemoved", { projectId: "p1" })).toBe("/projects/p1");
      expect(notificationHref("memberRemoved", { name: "Ada" })).toBe("/projects");
    });

    // The email puts the app's address in front: "https://app.example" + "@evil.example".
    it.each(["https://evil.example", "//evil.example", "/\\evil.example", "@evil.example", ""])(
      "never leaves the site: %j",
      (path) => {
        definition.href = (data) => data.path ?? "/projects";
        expect(notificationHref("memberRemoved", { path })).toBe("/dashboard");
      },
    );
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
