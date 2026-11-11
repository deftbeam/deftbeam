import { deliverRenderedEmail } from "@/lib/email/deliver";
import type { RenderedEmail } from "@/lib/email/outbox";
import { createLogger } from "@/lib/logger";

import { defineJob } from "./define";

const log = createLogger("email");

/**
 * Retries an email whose first send failed. One more try as soon as a job runner picks it up,
 * then three more with exponential backoff (about 5, 10 and 20 minutes apart, with jitter), so the
 * fifth and last attempt comes 35 to 70 minutes after the first. After that the failure is logged.
 */
export const emailJob = defineJob<RenderedEmail>({
  name: "email",
  options: {
    retryLimit: 3,
    retryDelay: 300,
    retryBackoff: true,
    // Rendered emails hold sign-in and reset links: don't keep finished jobs around.
    deleteAfterSeconds: 86_400,
  },
  describe: (email) => `"${email.subject}" to ${email.to}`,
  run: (email, { env }) => deliverRenderedEmail(env, email),
});

/**
 * Sends right away and queues a retry only when that fails. The usual case has no delay, even
 * where jobs are processed only every few minutes (JOBS_RUNNER=cron).
 */
export async function sendNowOrRetryLater(
  email: RenderedEmail,
  deliver: (email: RenderedEmail) => Promise<void>,
  retryLater: (email: RenderedEmail) => Promise<unknown>,
): Promise<void> {
  try {
    await deliver(email);
  } catch (error) {
    log.warn("sending failed, will retry", { subject: email.subject, to: email.to, error });
    await retryLater(email);
  }
}
