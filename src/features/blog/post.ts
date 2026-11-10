import { z } from "zod";

// What every post declares at its top, `export const post = { ... }` (docs/blog.md), checked
// when the site is built so a typo fails the build instead of showing a broken page.
const detailsSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  /** The publication date, YYYY-MM-DD. */
  date: z.iso.date(),
  author: z.string().trim().min(1),
  /** A share image in public/, such as "/blog/my-post.png" (1200 × 630). */
  image: z.string().startsWith("/").optional(),
  /** Shown by `pnpm dev`, left out of production builds. */
  draft: z.boolean().default(false),
});

export type PostDetails = z.infer<typeof detailsSchema>;

/** A file name a post can have: lowercase words joined by hyphens, which becomes its address. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The post's details, or an error naming the file and what's wrong. */
export function parsePostDetails(value: unknown, file: string): PostDetails {
  const result = detailsSchema.safeParse(value);
  if (!result.success) {
    throw new Error(`${file}: \`export const post\` is invalid:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/** Whether drafts are shown: in development only, never in a production build. */
export function showsDrafts(nodeEnv = process.env.NODE_ENV): boolean {
  return nodeEnv !== "production";
}

// Han characters, read one by one rather than as words.
const HAN = /[㐀-鿿豈-﫿]/g;

/** Minutes to read a post's source: 220 words or 400 Chinese characters a minute, at least 1. */
export function readingMinutes(source: string): number {
  const text = source.replace(/^export const post = \{[\s\S]*?^\};?$/m, "");
  const characters = text.match(HAN)?.length ?? 0;
  const words = text.replace(HAN, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220 + characters / 400));
}

/** Newest first; posts of the same day by address, so the order never changes between builds. */
export function newestFirst<T extends { date: string; slug: string }>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
