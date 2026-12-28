import { beforeAll, describe, expect, it, vi } from "vitest";

import { reachableEndpoints } from "./endpoints";

// Holds ./endpoints.ts to the real Better Auth setup (../server.ts and the auth modules). Loading
// it needs settings, but nothing here connects to the database.
vi.mock("server-only", () => ({}));
vi.hoisted(() => {
  vi.stubEnv("DATABASE_URL", "postgresql://unused:unused@127.0.0.1:1/unused");
  vi.stubEnv("BETTER_AUTH_SECRET", "unused-secret-for-the-endpoint-list-test");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
});

type Schema = {
  shape?: Record<string, Schema>;
  def?: {
    type?: string;
    options?: Schema[];
    [part: string]: unknown;
  };
};
type Endpoint = { path?: string; options: { body?: Schema; query?: Schema } };

const NAMES_SOMEONE =
  /organization|(?<!re)member|user|role|team|invitation|slug|email|^orgId$|^providerId$|^id$/i;

/** The fields of a body or query, nested ones too; "*" where it takes any (`z.record()`). */
function fields(schema: Schema | undefined): string[] {
  if (!schema) return [];
  if (schema.shape) {
    return Object.entries(schema.shape).flatMap(([name, value]) => [name, ...fields(value)]);
  }
  const { type, innerType, left, right, in: input, element, options = [] } = schema.def ?? {};
  if (type === "record" || type === "any" || type === "unknown") return ["*"];
  // Inside `.optional()`, `.and()`, `.transform()`, an array and a union.
  const parts = [innerType, left, right, input, element, ...options] as (Schema | undefined)[];
  return parts.flatMap(fields);
}

function names({ options }: Endpoint): string[] {
  const all = new Set([...fields(options.body), ...fields(options.query)]);
  return [...all]
    .filter((field) => field === "*" || (NAMES_SOMEONE.test(field) && !/url$/i.test(field)))
    .sort();
}

describe("Better Auth's endpoints", () => {
  const listed = Object.assign({}, ...reachableEndpoints) as (typeof reachableEndpoints)[number];
  let endpoints: Map<string, Endpoint>;
  let closed: string[];

  beforeAll(async () => {
    const { auth } = await import("../server");
    // One without a path is for server code only.
    endpoints = new Map(
      (Object.values(auth.api) as unknown as Endpoint[]).flatMap((endpoint) =>
        endpoint.path ? [[endpoint.path, endpoint] as const] : [],
      ),
    );
    closed = (await auth.$context).options.disabledPaths ?? [];
  }, 60_000);

  it("are each closed, or listed with what keeps them safe", () => {
    const reachable = [...endpoints.keys()].filter((path) => !closed.includes(path));
    expect(reachable.sort()).toEqual(Object.keys(listed).sort());
  });

  it("take no input naming an organization, a person or a role that the list doesn't have", () => {
    const actual = Object.keys(listed).map((path) => [path, names(endpoints.get(path)!)]);
    const expected = Object.entries(listed).map(([path, entry]) => [path, entry.names]);
    expect(Object.fromEntries(actual)).toEqual(Object.fromEntries(expected));
  });

  // A path Better Auth renames would be open again under its new name.
  it("that are closed still exist under that path", () => {
    expect(closed.filter((path) => !endpoints.has(path))).toEqual([]);
  });

  // `disabledPaths` is compared with the address asked for, so "/callback/:id" there closes nothing.
  it("that are closed have no parameter in their path", () => {
    expect(closed.filter((path) => /[:*]/.test(path))).toEqual([]);
  });

  // The lists above are by path: a second endpoint there would hide the first.
  it("each have a path of their own", async () => {
    const { auth } = await import("../server");
    const paths = (Object.values(auth.api) as unknown as Endpoint[]).flatMap(
      ({ path }) => path ?? [],
    );
    expect(paths.filter((path, index) => paths.indexOf(path) !== index)).toEqual([]);
  });
});
