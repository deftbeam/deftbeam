import { isLocalUrl } from "@/lib/env-module";

/**
 * The start of every auth cookie's name. Browsers keep cookies per host, not per port, so two apps
 * on this computer (two copies of the kit, or this one and another product, each on its own port)
 * would read and overwrite each other's sessions. On localhost the port is therefore part of the
 * name. Everywhere else it's Better Auth's default, so deployed sessions are untouched.
 */
export function authCookiePrefix(appUrl: string): string {
  if (!URL.canParse(appUrl) || !isLocalUrl(appUrl)) return "better-auth";
  const url = new URL(appUrl);
  const port = url.port || (url.protocol === "https:" ? "443" : "80");
  return `better-auth-${port}`;
}
