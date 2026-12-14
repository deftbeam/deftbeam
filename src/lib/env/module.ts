import type { z } from "zod";

// A module's own environment variables, which src/lib/env/schema.ts adds to the app's. Like the
// schema itself, a module's file is plain TypeScript with relative imports only, because
// next.config.ts and drizzle.config.ts load it outside Next.js.

/** What every module's checks may read besides its own variables. */
export type BaseEnv = { NEXT_PUBLIC_APP_URL: string; BILLING_PROVIDER: string };

export type EnvModule<Shape extends z.ZodRawShape = z.ZodRawShape> = {
  shape: Shape;
  /** Payment providers the module adds to BILLING_PROVIDER. */
  billingProviders?: readonly string[];
  /** Checks across variables; report each problem with `ctx.addIssue()`. */
  check?(env: BaseEnv & z.infer<z.ZodObject<Shape>>, ctx: z.RefinementCtx): void;
};

/** Declares a module's variables, keeping their types for `Env`. */
export function envModule<Shape extends z.ZodRawShape>(module: EnvModule<Shape>) {
  return module;
}

// Turns the union of the modules' shapes into one shape holding all their variables: a function
// parameter of a union, inferred back, is the intersection of its members.
type Intersection<Union> = (Union extends unknown ? (value: Union) => void : never) extends (
  value: infer Both,
) => void
  ? Both
  : never;

// A list typed `EnvModule[]` has lost its modules' own shapes: `Env` would silently lose every
// module variable, so the call fails here instead, saying why.
type KeepsShapes<Modules extends readonly EnvModule[]> = [Modules[number]] extends [never]
  ? Modules
  : string extends keyof Modules[number]["shape"]
    ? "ENV_MODULES lost its modules' types: write it `as const satisfies readonly EnvModule[]`, with no type annotation"
    : Modules;

/**
 * Every listed module's variables in one shape, each keeping its type, so the schema spreads them
 * all from the one list and `Env` still names each variable. No modules: no variables. Two
 * modules declaring the same variable throw: one would silently replace the other's rules.
 */
export function moduleShapes<Modules extends readonly EnvModule[]>(
  modules: Modules & KeepsShapes<Modules>,
): [Modules[number]] extends [never] ? object : Intersection<Modules[number]["shape"]> {
  const shape: Record<string, z.ZodRawShape[string]> = {};
  for (const entry of modules as readonly EnvModule[]) {
    for (const [name, schema] of Object.entries(entry.shape)) {
      if (name in shape) throw new Error(`Two environment modules declare ${name}`);
      shape[name] = schema;
    }
  }
  // The runtime shape is the one the type describes, built key by key.
  return shape as [Modules[number]] extends [never]
    ? object
    : Intersection<Modules[number]["shape"]>;
}

/** Whether a URL points at this computer (or isn't a URL, which is reported elsewhere). */
export function isLocalUrl(url: string): boolean {
  if (!URL.canParse(url)) return true; // already reported as an invalid NEXT_PUBLIC_APP_URL
  const { hostname } = new URL(url);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}
