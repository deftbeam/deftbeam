import { beforeEach, expect, it, vi } from "vitest";

import { cancelOrganizationDeletion, scheduleOrganizationDeletion } from "../deletion";

// Scheduling a deletion tells every owner the date, so a second request (another owner, a tab left
// open) must not announce a later one: the first date is the one that stands.

const mocks = vi.hoisted(() => ({
  /** The rows the insert wrote: none when the deletion was already scheduled. */
  written: [] as { organizationId: string }[],
  /** Whether the person may delete the active organization. */
  allowed: true,
  recordEvent: vi.fn(),
  notify: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/lib/auth/organization", () => {
  const context = {
    user: { id: "user-1", name: "Olive" },
    organization: { id: "org-1", name: "Acme" },
  };
  return {
    requireOrg: async () => context,
    requirePermission: async () => {
      if (!mocks.allowed) throw new Error("redirect /dashboard");
      return context;
    },
  };
});
vi.mock("@/lib/billing/server", () => ({ getBillingAccount: async () => null }));
vi.mock("@/lib/db", () => ({
  db: {
    insert: () => ({
      values: () => ({ onConflictDoNothing: () => ({ returning: async () => mocks.written }) }),
    }),
  },
}));
vi.mock("@/lib/events/server", () => ({ recordEvent: mocks.recordEvent }));
vi.mock("@/lib/notifications/server", () => ({ notify: mocks.notify }));

beforeEach(() => vi.clearAllMocks());

it("records the deletion and tells the owners when it schedules it", async () => {
  mocks.written = [{ organizationId: "org-1" }];
  expect(await scheduleOrganizationDeletion("org-1")).toBeNull();
  expect(mocks.recordEvent).toHaveBeenCalledOnce();
  expect(mocks.notify).toHaveBeenCalledOnce();
});

it("announces nothing when it was already scheduled, and shows the page as it is", async () => {
  mocks.written = [];
  expect(await scheduleOrganizationDeletion("org-1")).toBeNull();
  expect(mocks.recordEvent).not.toHaveBeenCalled();
  expect(mocks.notify).not.toHaveBeenCalled();
  expect(mocks.refresh).toHaveBeenCalledOnce();
});

it("does nothing for a page that shows another organization", async () => {
  mocks.written = [{ organizationId: "org-1" }];
  expect(await scheduleOrganizationDeletion("org-2")).toBe("switchedElsewhere");
  expect(await cancelOrganizationDeletion("org-2")).toBe("switchedElsewhere");
  expect(mocks.recordEvent).not.toHaveBeenCalled();
  expect(mocks.notify).not.toHaveBeenCalled();
});

it("says so too to someone who may not delete the organization switched to", async () => {
  mocks.allowed = false;
  try {
    expect(await scheduleOrganizationDeletion("org-2")).toBe("switchedElsewhere");
    expect(await cancelOrganizationDeletion("org-2")).toBe("switchedElsewhere");
    await expect(scheduleOrganizationDeletion("org-1")).rejects.toThrow("redirect /dashboard");
  } finally {
    mocks.allowed = true;
  }
});
