// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

import { authClient, setShownOrganization } from "../client";

afterEach(() => vi.unstubAllGlobals());

it("returns a dropped connection as an error instead of throwing", async () => {
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  const { data, error } = await authClient.updateUser({ name: "Ada" });
  expect(data).toBeNull();
  expect(error).toMatchObject({ code: "NO_CONNECTION", status: 503 });
});

it("passes the server's own errors on", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ code: "BROKEN" }, { status: 500 }));
  const { error } = await authClient.updateUser({ name: "Ada" });
  expect(error).toMatchObject({ code: "BROKEN", status: 500 });
});

it("says which organization the page shows, once the signed-in layout has set it", async () => {
  const sent: (string | null)[] = [];
  vi.stubGlobal("fetch", async (_input: unknown, init?: RequestInit) => {
    sent.push(new Headers(init?.headers).get("x-shown-organization"));
    return Response.json({});
  });
  await authClient.updateUser({ name: "Ada" });
  setShownOrganization("org-1");
  await authClient.updateUser({ name: "Ada" });
  setShownOrganization(null);
  await authClient.updateUser({ name: "Ada" });
  expect(sent).toEqual([null, "org-1", null]);
});
