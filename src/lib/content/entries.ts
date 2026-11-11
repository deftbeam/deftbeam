import { z } from "zod";

// What the site's MDX collections (the blog, the changelog) have in common: entries are files in
// src/content/<collection>/<locale>/, each declaring its details at the top, with drafts that
// only `pnpm dev` shows. Plain functions, so the unit tests cover them without Next.js.

/** A file name an entry can have: lowercase words or numbers joined by hyphens. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * An entry's details (`export const <name> = { ... }` at the top of its file), or an error naming
 * the file and what's wrong, so a typo fails the build instead of showing a broken page.
 */
export function parseDetails<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  file: string,
  exportName: string,
): z.infer<Schema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(
      `${file}: \`export const ${exportName}\` is invalid:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

/** Whether drafts are shown: in development only, never in a production build. */
export function showsDrafts(nodeEnv = process.env.NODE_ENV): boolean {
  return nodeEnv !== "production";
}

/** Newest first; entries of the same day by address, so the order never changes between builds. */
export function newestFirst<T extends { date: string; slug: string }>(entries: readonly T[]): T[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

/** A YYYY-MM-DD date as midnight UTC, the day it names wherever it's read. */
export function dayOf(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}
