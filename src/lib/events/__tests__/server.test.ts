import { afterEach, describe, expect, it, vi } from "vitest";

import { eventListeners, onBehalfSources } from "../listeners";
import { clientIp, recordEvent } from "../server";

vi.mock("server-only", () => ({}));
// An empty registry of its own, so the test doesn't load the listeners a project has added.
vi.mock("../listeners", () => ({ eventListeners: [], onBehalfSources: [] }));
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
    onBehalfSources.length = 0;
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

  const support = { by: "support", id: "staff-1", name: "Jane" };

  it("adds who acts on the actor's behalf, from the first source that answers", async () => {
    const received: { onBehalf?: unknown }[] = [];
    eventListeners.push(async (recorded) => void received.push(recorded));
    onBehalfSources.push(
      async () => null,
      async () => support,
    );
    await recordEvent(event);
    expect(received[0]?.onBehalf).toEqual(support);
  });

  it("leaves it out when no source answers, and keeps one the caller gave", async () => {
    const received: { onBehalf?: unknown }[] = [];
    eventListeners.push(async (recorded) => void received.push(recorded));
    await recordEvent(event);
    expect(received[0]).not.toHaveProperty("onBehalf");
    onBehalfSources.push(async () => ({ ...support, name: "Someone else" }));
    await recordEvent({ ...event, onBehalf: support });
    expect(received[1]?.onBehalf).toEqual(support);
  });

  it("skips a source that fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const received: { onBehalf?: unknown }[] = [];
    eventListeners.push(async (recorded) => void received.push(recorded));
    onBehalfSources.push(
      async () => {
        throw new Error("boom");
      },
      async () => support,
    );
    await recordEvent(event);
    expect(received[0]?.onBehalf).toEqual(support);
  });
});
