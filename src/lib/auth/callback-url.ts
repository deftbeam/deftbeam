export const DEFAULT_SIGNED_IN_PATH = "/dashboard";

/**
 * Returns `value` if it is a same-site path, otherwise the default. Callback URLs come from the
 * query string, so without this check `?callbackUrl=https://evil.example` would turn the
 * sign-in page into an open redirect.
 */
export function safeCallbackUrl(value: string | null | undefined): string {
  if (!value || !value.startsWith("/")) return DEFAULT_SIGNED_IN_PATH;
  // "//host" and "/\host" are protocol-relative URLs that browsers send off-site.
  if (value.startsWith("//") || value.startsWith("/\\")) return DEFAULT_SIGNED_IN_PATH;
  return value;
}

/** Links between sign-in and sign-up keep the destination, e.g. an invitation link. */
export function withCallbackUrl(path: string, callbackUrl: string): string {
  if (callbackUrl === DEFAULT_SIGNED_IN_PATH) return path;
  return `${path}?callbackUrl=${encodeURIComponent(callbackUrl)}`;
}
