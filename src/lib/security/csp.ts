// The Content Security Policy for pages (docs/security.md), set by src/proxy.ts. Plain
// TypeScript with relative imports, like env/schema.ts.
//
// Scripts and styles may be inline: Next.js writes each page's data and React's streaming into
// inline scripts that differ per page, and only a nonce per request (which renders every page on
// each request, giving up prerendering) could allow them one by one. What the policy does stop:
// scripts, frames and connections to any origin not listed, plugins, framing by other sites, a
// <base> tag redirecting relative URLs, and forms posting elsewhere.

import type { Env } from "../env/schema";

export const DIRECTIVES = [
  "default-src",
  "script-src",
  "style-src",
  "img-src",
  "font-src",
  "connect-src",
  "frame-src",
  "worker-src",
  "media-src",
  "object-src",
  "base-uri",
  "form-action",
  "frame-ancestors",
  "report-uri",
] as const;

export type Directive = (typeof DIRECTIVES)[number];
export type CspDirectives = Partial<Record<Directive, string[]>>;

/** What the policy reads: the app's settings, a feature's variables included. */
export type CspEnv = Pick<Env, "NODE_ENV" | "NEXT_PUBLIC_APP_URL" | "BILLING_PROVIDER"> &
  Partial<Env>;

/** A feature's origins: listed in ./csp-sources.ts, read with the running app's settings. */
export type CspSource = (env: CspEnv) => CspDirectives;

const BASE: CspDirectives = {
  "default-src": ["'self'"],
  "script-src": ["'self'", "'unsafe-inline'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  // Avatars come from sign-in providers (Google, GitHub) and posts may show any image; an image
  // can't run code.
  "img-src": ["'self'", "data:", "blob:", "https:"],
  "font-src": ["'self'"],
  "connect-src": ["'self'"],
  "frame-src": ["'self'"],
  "worker-src": ["'self'", "blob:"],
  "media-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
};

/** The policy's header value, from the base above and every feature's origins. */
export function buildCsp(env: CspEnv, sources: readonly CspSource[]): string {
  const merged = new Map<Directive, Set<string>>();
  const add = (directives: CspDirectives) => {
    for (const [name, values] of Object.entries(directives) as [Directive, string[]][]) {
      const set = merged.get(name) ?? new Set();
      for (const value of values) set.add(value);
      merged.set(name, set);
    }
  };
  add(BASE);
  if (env.NODE_ENV === "development") {
    // React's development build uses eval for its debugging, and the dev server reloads pages
    // over a WebSocket.
    add({ "script-src": ["'unsafe-eval'"], "connect-src": ["ws:", "wss:"] });
  }
  for (const source of sources) add(source(env));

  const parts = DIRECTIVES.filter((name) => merged.has(name)).map(
    (name) => `${name} ${[...merged.get(name)!].join(" ")}`,
  );
  // Behind HTTPS, load nothing over plain HTTP. Not on http://localhost, where it would ask for
  // https:// files that aren't there.
  if (new URL(env.NEXT_PUBLIC_APP_URL).protocol === "https:") {
    parts.push("upgrade-insecure-requests");
  }
  return parts.join("; ");
}
