import { z } from "zod";

import { parseDetails } from "@/lib/content/entries";

// What every changelog entry declares at its top, `export const entry = { ... }`
// (docs/changelog.md). Its date is the start of its file name.

export const TAGS = ["new", "improved", "fixed"] as const;

const detailsSchema = z.object({
  title: z.string().trim().min(1),
  /** Shown next to the date. */
  tag: z.enum(TAGS).optional(),
  /** Shown by `pnpm dev`, left out of production builds. */
  draft: z.boolean().default(false),
});

export type EntryDetails = z.infer<typeof detailsSchema>;

/** The entry's details, or an error naming the file and what's wrong. */
export function parseEntryDetails(value: unknown, file: string): EntryDetails {
  return parseDetails(detailsSchema, value, file, "entry");
}

const FILE_NAME = /^(\d{4}-\d{2}-\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The date an entry's file name starts with (2026-11-11-dark-mode), or null without a real one. */
export function entryDate(slug: string): string | null {
  const date = FILE_NAME.exec(slug)?.[1];
  return date && z.iso.date().safeParse(date).success ? date : null;
}
