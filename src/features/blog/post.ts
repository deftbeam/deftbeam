import { z } from "zod";

import { parseDetails } from "@/lib/content/entries";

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

/** The post's details, or an error naming the file and what's wrong. */
export function parsePostDetails(value: unknown, file: string): PostDetails {
  return parseDetails(detailsSchema, value, file, "post");
}

// Han characters, read one by one rather than as words.
const HAN = /[㐀-鿿豈-﫿]/g;

/** Minutes to read a post's source: 220 words or 400 Chinese characters a minute, at least 1. */
export function readingMinutes(source: string): number {
  const text = source.replace(/^export const post = \{[\s\S]*?^\};?$/m, "");
  const characters = text.match(HAN)?.length ?? 0;
  const words = text.replace(HAN, " ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220 + characters / 400));
}
