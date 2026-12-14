import { describe, expect, it } from "vitest";
import { z } from "zod";

import { envModule, moduleShapes } from "../module";

const first = envModule({ shape: { FIRST_MODE: z.enum(["a", "b"]).default("a") } });
const second = envModule({ shape: { SECOND_URL: z.url().optional() } });

describe("moduleShapes", () => {
  it("puts every module's variables in one shape, keeping their rules", () => {
    const schema = z.object(moduleShapes([first, second] as const));

    expect(schema.parse({})).toEqual({ FIRST_MODE: "a" });
    expect(schema.safeParse({ FIRST_MODE: "c" }).success).toBe(false);
    expect(schema.safeParse({ SECOND_URL: "not a url" }).success).toBe(false);
  });

  it("has no variables without modules", () => {
    expect(moduleShapes([] as const)).toEqual({});
  });

  it("refuses two modules declaring the same variable", () => {
    const again = envModule({ shape: { FIRST_MODE: z.string().optional() } });

    expect(() => moduleShapes([first, again] as const)).toThrow(
      "Two environment modules declare FIRST_MODE",
    );
  });
});
