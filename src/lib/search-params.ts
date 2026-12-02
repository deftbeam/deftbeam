/** A Next.js `searchParams` value normalized to a single string (empty when absent). */
export function firstParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

/**
 * Builds an internal URL with non-empty query parameters and an optional hash fragment.
 * `undefined`, `null` and `""` values are omitted so URLs stay clean and shareable.
 */
export function buildHref(
  pathname: string,
  params: Record<string, string | number | undefined | null> = {},
  hash?: string,
) {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    sp.set(key, String(value));
  }
  const search = sp.toString();
  const fragment = hash ? `#${hash.replace(/^#/, "")}` : "";
  return `${pathname}${search ? `?${search}` : ""}${fragment}`;
}
