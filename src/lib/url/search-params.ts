import type { z } from "zod";

/** A page's `searchParams`, as Next.js gives them. */
export type SearchParams = Record<string, string | string[] | undefined>;

/** Query parameters for a link; `undefined`, `null` and `""` are left out. */
export type HrefParams = Record<string, string | number | undefined | null>;

/**
 * A Next.js `searchParams` value normalized to a single string (empty when absent). Without NUL
 * characters (`?q=%00`): PostgreSQL refuses them in text, so a search would fail the page.
 */
export function firstParam(value: string | string[] | undefined) {
  return ((Array.isArray(value) ? value[0] : value) ?? "").replaceAll("\0", "");
}

/**
 * Reads a page's search params with a Zod object schema, one string per key (an empty value
 * counts as absent). Give every field a `.catch()`, so a hand-edited or stale link falls back
 * instead of failing the page:
 *
 *     parseSearchParams(z.object({ q: z.string().trim().catch(""), status: z.enum(STATUSES).catch("all") }), await searchParams)
 */
export function parseSearchParams<T extends z.ZodObject>(
  schema: T,
  params: SearchParams,
): z.infer<T> {
  const single = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [key, firstParam(value) || undefined]),
  );
  return schema.parse(single);
}

/**
 * Builds an internal URL with non-empty query parameters and an optional hash fragment.
 * `undefined`, `null` and `""` values are omitted so URLs stay clean and shareable.
 */
export function buildHref(pathname: string, params: HrefParams = {}, hash?: string) {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    sp.set(key, String(value));
  }
  const search = sp.toString();
  const fragment = hash ? `#${hash.replace(/^#/, "")}` : "";
  return `${pathname}${search ? `?${search}` : ""}${fragment}`;
}
