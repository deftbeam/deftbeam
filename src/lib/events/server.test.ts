import { afterEach, describe, expect, it, vi } from "vitest";

import { eventListeners } from "./listeners";
import { clientIp, recordEvent } from "./server";

vi.mock("server-only", () => ({}));
// An empty registry of its own, so the test doesn't load the listeners a project has added.
vi.mock("./listeners", () => ({ eventListeners: [] }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }),
}));

describe("clientIp", () => {
  it("takes the first X-Forwarded-For address, then X-Real-IP", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" }))).toBe(
      "203.0.113.7",
    );
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe("recordEvent", () => {
  afterEach(() => {
    eventListeners.length = 0;
    vi.restoreAllMocks();
  });

  const event = {
    type: "project.created",
    organizationId: "org-1",
    actorId: "user-1",
  } as const;

  it("gives every listener the event with the request's address and a time", async () => {
    const received: unknown[] = [];
    eventListeners.push(async (recorded) => void received.push(recorded));
    await recordEvent(event);
    expect(received).toEqual([{ ...event, ip: "203.0.113.7", at: expect.any(Date) }]);
  });

  it("keeps an address given by the caller, even none", async () => {
    const received: { ip: string | null }[] = [];
    eventListeners.push(async (recorded) => void received.push(recorded));
    await recordEvent({ ...event, ip: null });
    expect(received[0]?.ip).toBeNull();
  });

  it("runs the other listeners when one fails, and doesn't throw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const second = vi.fn(async () => {});
    eventListeners.push(async () => {
      throw new Error("boom");
    }, second);
    await expect(recordEvent(event)).resolves.toBeUndefined();
    expect(second).toHaveBeenCalledOnce();
  });
});
