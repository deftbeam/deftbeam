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

/** Whether a URL points at this computer (or isn't a URL, which is reported elsewhere). */
export function isLocalUrl(url: string): boolean {
  if (!URL.canParse(url)) return true; // already reported as an invalid NEXT_PUBLIC_APP_URL
  const { hostname } = new URL(url);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}
