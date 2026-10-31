import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";

import type { OutboxEntry } from "../../src/lib/email/outbox";

const OUTBOX_DIR = path.join(process.cwd(), ".outbox");

// Read a batch at a time: the outbox keeps every email of every run, and opening thousands of
// files at once, from several parallel tests, runs out of file handles (EMFILE).
const BATCH = 100;

async function readOutbox(): Promise<OutboxEntry[]> {
  const files = (await readdir(OUTBOX_DIR).catch(() => [] as string[])).filter((file) =>
    file.endsWith(".json"),
  );
  const entries: OutboxEntry[] = [];
  for (let start = 0; start < files.length; start += BATCH) {
    const batch = files.slice(start, start + BATCH);
    entries.push(
      ...(await Promise.all(
        batch.map(async (file) => JSON.parse(await readFile(path.join(OUTBOX_DIR, file), "utf8"))),
      )),
    );
  }
  return entries.sort((a, b) => a.sentAt.localeCompare(b.sentAt));
}

/**
 * Waits for the newest email to `to` whose subject matches, and returns its first link.
 * Emails are sent after the response (see `queueEmail` in src/lib/auth/server.ts), so poll.
 */
export async function latestEmailLink(to: string, subject: RegExp, since = new Date(0)) {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const match = (await readOutbox())
          .filter((e) => e.to === to && subject.test(e.subject) && new Date(e.sentAt) >= since)
          .at(-1);
        link = match?.links[0];
        return link;
      },
      { message: `email to ${to} matching ${subject}`, timeout: 10_000 },
    )
    .toBeTruthy();
  return link!;
}

/** Waits for the newest email to `to` whose subject matches, and returns all of it. */
export async function latestEmail(to: string, subject: RegExp) {
  let email: OutboxEntry | undefined;
  await expect
    .poll(
      async () => {
        email = (await readOutbox()).filter((e) => e.to === to && subject.test(e.subject)).at(-1);
        return email;
      },
      { message: `email to ${to} matching ${subject}`, timeout: 10_000 },
    )
    .toBeTruthy();
  return email!;
}

export async function hasEmail(to: string, subject: RegExp) {
  return (await readOutbox()).some((e) => e.to === to && subject.test(e.subject));
}

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
}
