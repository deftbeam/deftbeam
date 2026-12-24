import { beforeEach, expect, it, vi } from "vitest";

import { scheduleOrganizationDeletion } from "../deletion";

// Scheduling a deletion tells every owner the date, so a second request (another owner, a tab left
// open) must not announce a later one: the first date is the one that stands.

const mocks = vi.hoisted(() => ({
  /** The rows the insert wrote: none when the deletion was already scheduled. */
  written: [] as { organizationId: string }[],
  recordEvent: vi.fn(),
  notify: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/lib/auth/organization", () => ({
  requirePermission: async () => ({
    user: { id: "user-1", name: "Olive" },
    organization: { id: "org-1", name: "Acme" },
  }),
}));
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
  expect(await scheduleOrganizationDeletion()).toBeNull();
  expect(mocks.recordEvent).toHaveBeenCalledOnce();
  expect(mocks.notify).toHaveBeenCalledOnce();
});

it("announces nothing when it was already scheduled, and shows the page as it is", async () => {
  mocks.written = [];
  expect(await scheduleOrganizationDeletion()).toBeNull();
  expect(mocks.recordEvent).not.toHaveBeenCalled();
  expect(mocks.notify).not.toHaveBeenCalled();
  expect(mocks.refresh).toHaveBeenCalledOnce();
});
