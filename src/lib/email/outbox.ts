import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

// Where EMAIL_TRANSPORT=outbox writes messages. Open the JSON files to read the emails the app
// "sent"; the end-to-end tests read verification and reset links from here too.
export const OUTBOX_DIR = path.join(process.cwd(), ".outbox");

export type RenderedEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra headers, such as List-Unsubscribe on notification emails. */
  headers?: Record<string, string>;
};

export type OutboxEntry = RenderedEmail & { sentAt: string; links: string[] };

/**
 * The start of an outbox file's name for an email sent at `date`. Names sort in sending order,
 * so a reader can skip older emails by comparing names, without opening the files.
 */
export function outboxStamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, "-");
}

export function extractLinks(text: string): string[] {
  return [...new Set(text.match(/https?:\/\/[^\s<>"')\]]+/g) ?? [])];
}

// To try out retries without a real email provider: create an empty file named after the
// recipient in .outbox/fail-next/ (for example `.outbox/fail-next/ada@example.com`). The next
// email to that address fails once, as if the provider were down, and the file is removed.
export const FAIL_NEXT_DIR = "fail-next";

/** True once per marker file: removing it is what claims the simulated failure. */
async function claimSimulatedFailure(to: string, dir: string): Promise<boolean> {
  const name = to.toLowerCase();
  // Addresses may contain "/" or "\"; never let one point outside the marker folder.
  if (path.basename(name) !== name || name.startsWith(".")) return false;
  return rm(path.join(dir, FAIL_NEXT_DIR, name)).then(
    () => true,
    () => false,
  );
}

export async function writeToOutbox(email: RenderedEmail, dir = OUTBOX_DIR): Promise<string> {
  if (await claimSimulatedFailure(email.to, dir)) {
    throw new Error(`Simulated delivery failure for ${email.to} (${FAIL_NEXT_DIR} marker)`);
  }

  const sentAt = new Date();
  const entry: OutboxEntry = {
    ...email,
    sentAt: sentAt.toISOString(),
    links: extractLinks(email.text),
  };

  // Timestamp first so files sort in sending order; the random suffix keeps two emails sent
  // in the same millisecond from overwriting each other.
  const stamp = outboxStamp(sentAt);
  const suffix = Math.random().toString(36).slice(2, 8);
  const file = path.join(dir, `${stamp}-${suffix}.json`);
  // Printed before the file is written: on a server whose folder the app can't write to, the log
  // is then the only place to find the first account's confirmation link.
  console.info(
    `[email] "${entry.subject}" -> ${entry.to}\n${entry.links.map((l) => `  ${l}`).join("\n")}`,
  );
  try {
    await mkdir(dir, { recursive: true });
    // Write then rename, so anything watching the folder never reads a half-written file.
    await writeFile(`${file}.tmp`, JSON.stringify(entry, null, 2));
    await rename(`${file}.tmp`, file);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Couldn't write the email to ${dir} (check who owns the folder): ${reason}`, {
      cause: error,
    });
  }
  return file;
}
