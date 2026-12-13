import { describe, expect, it } from "vitest";

describe("instrumentation-client", () => {
  // It sets zod's shared settings without importing zod (so public pages don't download it).
  // If a zod update stops reading that global, this fails instead of CSP reports coming back.
  it("turns on zod's jitless mode through the global zod reads", async () => {
    await import("../instrumentation-client");
    const { globalConfig } = await import("zod/v4/core");

    expect(globalConfig.jitless).toBe(true);
  });
});
