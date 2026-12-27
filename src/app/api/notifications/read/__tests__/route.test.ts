import { beforeEach, expect, it, vi } from "vitest";

import { onBehalfSources } from "@/lib/events/listeners";

import { POST } from "../route";

const queries = vi.hoisted(() => ({
  currentRecipient: vi.fn(async () => ({ userId: "user-1", organizationId: "org-1" })),
  markAllRead: vi.fn(async () => new Date("2026-01-01T00:00:00Z")),
  markRead: vi.fn(async () => true),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "http://localhost:3000" } }));
vi.mock("@/lib/events/listeners", () => ({ eventListeners: [], onBehalfSources: [] }));
vi.mock("@/features/notifications/queries", () => queries);

const post = (body: unknown) =>
  POST(
    new Request("http://localhost:3000/api/notifications/read", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  onBehalfSources.length = 0;
});

it("marks one or all read for the person themselves", async () => {
  expect((await post({ id: "n1" })).status).toBe(200);
  expect(queries.markRead).toHaveBeenCalledOnce();
  const all = await post({ all: true });
  expect(await all.json()).toEqual({ ok: true, readUpTo: "2026-01-01T00:00:00.000Z" });
});

it("leaves them unread while someone acts on the person's behalf", async () => {
  onBehalfSources.push(async () => ({ by: "support", id: "staff-1", name: "Jane" }));
  expect((await post({ id: "n1" })).status).toBe(403);
  expect((await post({ all: true })).status).toBe(403);
  expect(queries.markRead).not.toHaveBeenCalled();
  expect(queries.markAllRead).not.toHaveBeenCalled();
});
