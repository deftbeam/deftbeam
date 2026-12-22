// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";

import { authClient } from "../client";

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
