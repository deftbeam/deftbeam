export const DEFAULT_SIGNED_IN_PATH = "/dashboard";

/** Any origin works as the base for resolving a callback URL: only whether it leaves matters. */
const SAME_SITE = "http://same-site.invalid";

/**
 * Returns `value` if it is a same-site path, otherwise the default. Callback URLs come from the
 * query string, so without this check `?callbackUrl=https://evil.example` would turn the
 * sign-in page into an open redirect.
 */
export function safeCallbackUrl(value: string | null | undefined): string {
  if (!value || !value.startsWith("/")) return DEFAULT_SIGNED_IN_PATH;
  // "//host" and "/\host" are protocol-relative URLs that browsers send off-site.
  if (value.startsWith("//") || value.startsWith("/\\")) return DEFAULT_SIGNED_IN_PATH;
  // URL parsing also drops tabs and newlines, so "/\t/host" ends up as "//host": resolve the value
  // the way the redirect will, and keep it only if it stays on this site. "/\t/ host" doesn't
  // resolve at all (a space in the host), which throws: that's not a destination either.
  // Dots resolve away too: "/a/..//host" is the path "//host", and Next.js sends a redirect within
  // the site as its path alone.
  try {
    const url = new URL(value, SAME_SITE);
    if (url.origin !== SAME_SITE || url.pathname.startsWith("//")) return DEFAULT_SIGNED_IN_PATH;
  } catch {
    return DEFAULT_SIGNED_IN_PATH;
  }
  return value;
}

/**
 * Where src/proxy.ts sends a signed-out visitor who opens a signed-in page: the sign-in form, which
 * brings them back afterwards. A failed email link (expired, already used) arrives at that page with
 * Better Auth's `?error=`: it moves to the form, which explains it, so it isn't in the destination.
 */
export function signInHref(path: string, search: string): string {
  const params = new URLSearchParams(search);
  const error = params.get("error");
  if (!error) return `/sign-in?${new URLSearchParams({ callbackUrl: path + search })}`;
  params.delete("error");
  params.delete("error_description");
  const callbackUrl = params.size > 0 ? `${path}?${params}` : path;
  return `/sign-in?${new URLSearchParams({ callbackUrl, error })}`;
}

/** Links between sign-in and sign-up keep the destination, e.g. an invitation link. */
export function withCallbackUrl(path: string, callbackUrl: string): string {
  if (callbackUrl === DEFAULT_SIGNED_IN_PATH) return path;
  return `${path}?callbackUrl=${encodeURIComponent(callbackUrl)}`;
}

/**
 * A link to a page of one organization, for emails: a plain path opens in whichever organization
 * the reader is working in. The route behind it (organizations/[id]/open) goes straight on when
 * that's the one, and otherwise asks before switching (organizations/[id]/switch).
 */
export function organizationHref(organizationId: string, path: string): string {
  return `/organizations/${encodeURIComponent(organizationId)}/open?to=${encodeURIComponent(path)}`;
}

/**
 * Where a "get started" link (StartLink) sends a visitor who turns out to be signed in, as a
 * query parameter on `/sign-up`. Not `callbackUrl`: that one is also where a new account goes
 * once it's made, and a new account has no organization to open Settings > Billing with.
 */
export const SIGNED_IN_PARAM = "signedIn";

/** A public page's sign-up link that leads signed-in visitors to `signedInHref` instead. */
export function signUpHref(signedInHref: string): string {
  if (signedInHref === DEFAULT_SIGNED_IN_PATH) return "/sign-up";
  return `/sign-up?${SIGNED_IN_PARAM}=${encodeURIComponent(signedInHref)}`;
}

/**
 * Where the guards (`requireUser()`, `requireOrg()`) send someone whose session cookie no longer
 * opens a session (it expired or was revoked). The marker tells src/proxy.ts to show the form:
 * sending a visitor with a cookie straight back into the app would loop.
 */
export const SESSION_ENDED_PATH = "/sign-in?session=ended";

/**
 * Where src/proxy.ts sends a visitor with a session cookie who opens `/sign-in` or `/sign-up`:
 * where the link was headed (`callbackUrl`, else StartLink's `signedIn`), else the dashboard.
 * Null when the guards just sent them there because their session ended, a sign-in failed
 * (`?error=`), or they reset their password (`?reset=success`), which ends every session: the cookie
 * may be an old one, and going on would lose the explanation. The page itself sends on someone whose
 * session is good.
 */
export function signedInDestination(params: URLSearchParams): string | null {
  if (params.get("session") === "ended" || params.get("reset") === "success") return null;
  if (params.has("error")) return null;
  return safeCallbackUrl(params.get("callbackUrl") ?? params.get(SIGNED_IN_PARAM));
}
