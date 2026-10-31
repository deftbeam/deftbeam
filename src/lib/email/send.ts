import "server-only";

import { env } from "@/lib/env";
import { emailJob, sendNowOrRetryLater } from "@/lib/jobs/email";
import { enqueue } from "@/lib/jobs/server";

import { deliverRenderedEmail, renderEmail, type EmailMessage } from "./deliver";

export type { EmailMessage };

/**
 * Sends an email now. If that fails, the email is queued and retried for about an hour (see
 * `emailJob`); this only throws when it can't even be queued.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  await sendNowOrRetryLater(
    await renderEmail(message),
    (email) => deliverRenderedEmail(env, email),
    (email) => enqueue(emailJob, email),
  );
}
