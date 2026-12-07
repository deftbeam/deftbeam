import "server-only";

import { env } from "@/lib/env";
import { emailJob, sendNowOrRetryLater } from "@/lib/jobs/email";
import { enqueue } from "@/lib/jobs/server";

import { keepDemoEmail } from "./demo";
import { deliverRenderedEmail, renderEmail, type EmailMessage } from "./deliver";

export type { EmailMessage };

/**
 * Sends an email now. If that fails, the email is queued and retried for about an hour (see
 * `emailJob`); this only throws when it can't even be queued.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const email = await renderEmail(message);
  // A public demo sends nothing; its sandboxes' emails go to their inbox (./demo.ts).
  if (env.DEMO_MODE) {
    const { requestedBy, invitationId } = message;
    return keepDemoEmail(email, { requestedBy, invitationId });
  }
  await sendNowOrRetryLater(
    email,
    (email) => deliverRenderedEmail(env, email),
    (email) => enqueue(emailJob, email),
  );
}
