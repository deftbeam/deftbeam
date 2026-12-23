import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";

import { type OutboxEntry, outboxStamp } from "../../src/lib/email/outbox";

const OUTBOX_DIR = path.join(process.cwd(), ".outbox");

// The outbox keeps every email of every run (26,000 files in a checkout used for two months), so
// each test worker reads only those sent since it started: every email a test waits for is sent
// by that test. Files are named by when they were sent, so the older ones are skipped by name,
// unopened, and an email of an earlier run can never be mistaken for this one's.
const STARTED = outboxStamp(new Date());

// Read a batch at a time: opening hundreds of files at once, from several parallel tests, runs
// out of file handles (EMFILE).
const BATCH = 100;

// An email's file never changes once written, so each test worker parses it once and later polls
// read only new files. Without this every poll parsed the whole outbox (18,000 files, 200 MB
// after a few weeks), so a poll took seconds under load and a 10-second wait for a sign-up
// email ran out with the email already there.
// Each is kept without its HTML, the bulk of the file, which no test reads.
type Email = Omit<OutboxEntry, "html">;
const parsed = new Map<string, Email>();

async function readOutbox(): Promise<Email[]> {
  const files = (await readdir(OUTBOX_DIR).catch(() => [] as string[])).filter(
    (file) => file.endsWith(".json") && file >= STARTED && !parsed.has(file),
  );
  for (let start = 0; start < files.length; start += BATCH) {
    const batch = files.slice(start, start + BATCH);
    await Promise.all(
      batch.map(async (file) => {
        const email: Partial<OutboxEntry> = JSON.parse(
          await readFile(path.join(OUTBOX_DIR, file), "utf8"),
        );
        delete email.html;
        parsed.set(file, email as Email);
      }),
    );
  }
  return [...parsed.values()].sort((a, b) => a.sentAt.localeCompare(b.sentAt));
}

/** A pattern, or plain text the subject contains: for text holding a name, whatever it's made of. */
type Subject = RegExp | string;

const matches = (text: string, subject: Subject) =>
  typeof subject === "string" ? text.includes(subject) : subject.test(text);

/**
 * Waits for the newest email to `to` whose subject matches, and returns its first link.
 * Emails are sent after the response (see `queueEmail` in src/lib/auth/server.ts), so poll.
 */
export async function latestEmailLink(to: string, subject: Subject, since = new Date(0)) {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const match = (await readOutbox())
          .filter((e) => e.to === to && matches(e.subject, subject) && new Date(e.sentAt) >= since)
          .at(-1);
        link = match?.links[0];
        return link;
      },
      { message: `email to ${to} matching ${subject}`, timeout: 10_000 },
    )
    .toBeTruthy();
  return link!;
}

/** Waits for the newest email to `to` whose subject matches, and returns it (all but its HTML). */
export async function latestEmail(to: string, subject: Subject) {
  let email: Email | undefined;
  await expect
    .poll(
      async () => {
        email = (await readOutbox())
          .filter((e) => e.to === to && matches(e.subject, subject))
          .at(-1);
        return email;
      },
      { message: `email to ${to} matching ${subject}`, timeout: 10_000 },
    )
    .toBeTruthy();
  return email!;
}

export async function hasEmail(to: string, subject: Subject) {
  return (await readOutbox()).some((e) => e.to === to && matches(e.subject, subject));
}

export function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`;
}
