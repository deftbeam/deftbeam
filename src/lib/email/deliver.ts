import { createTransport, type Transporter } from "nodemailer";
import { render } from "react-email";
import { Resend } from "resend";

import type { Env } from "@/lib/env/schema";
import { createLogger } from "@/lib/logger";

import { writeToOutbox, type RenderedEmail } from "./outbox";
import { smtpOptions, type SmtpEnv } from "./smtp";

const log = createLogger("email");

export type EmailMessage = {
  to: string;
  subject: string;
  react: React.ReactElement;
  headers?: Record<string, string>;
  /**
   * The signed-in account whose action sent it, when that isn't the recipient (a code sent to a
   * new address, an invitation). A public demo keeps such an email in that account's sandbox
   * inbox, never in the sandbox of whoever else uses the recipient's address.
   */
  requestedBy?: string;
  /** The invitation an invitation email carries, for a public demo's "Open as". */
  invitationId?: string;
};

export type EmailEnv = SmtpEnv &
  Pick<Env, "NODE_ENV" | "EMAIL_TRANSPORT" | "EMAIL_FROM" | "RESEND_API_KEY" | "DEMO_MODE">;

let smtp: Transporter | undefined;
let resend: Resend | undefined;
let warnedAboutOutbox = false;

/** Turns a React Email message into the HTML and plain text that every transport sends. */
export async function renderEmail({
  to,
  subject,
  react,
  headers,
}: EmailMessage): Promise<RenderedEmail> {
  return {
    to,
    subject,
    html: await render(react),
    text: await render(react, { plainText: true }),
    ...(headers && { headers }),
  };
}

/**
 * Renders and sends an email with the transport `env` selects. App code calls `sendEmail()` in
 * send.ts instead; this takes the environment as an argument so `pnpm email:test` can run the
 * same code outside Next.js.
 */
export async function deliverEmail(env: EmailEnv, message: EmailMessage): Promise<void> {
  await deliverRenderedEmail(env, await renderEmail(message));
}

/**
 * Sends an already rendered email. Retries from the job queue use this directly: the queue stores
 * the rendered email, since a React element can't be saved in the database.
 */
export async function deliverRenderedEmail(env: EmailEnv, email: RenderedEmail): Promise<void> {
  const { to, subject, html, text, headers } = email;

  // A public demo sends nothing: its addresses are made up, and anyone could otherwise use it to
  // send invitations to real people. sendEmail() keeps sandboxes' emails for their inbox instead;
  // this catches what reaches a transport another way (a queued job, `pnpm email:test`).
  if (env.DEMO_MODE) {
    log.info("demo: not sending", { subject, to });
    return;
  }

  if (env.EMAIL_TRANSPORT === "smtp") {
    smtp ??= createTransport(smtpOptions(env));
    try {
      await smtp.sendMail({ from: env.EMAIL_FROM, to, subject, html, text, headers });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Sending the email to ${to} over SMTP failed: ${reason}`, { cause: error });
    }
    return;
  }

  if (env.EMAIL_TRANSPORT === "resend") {
    resend ??= new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to,
      subject,
      html,
      text,
      headers,
    });
    if (error) throw new Error(`Resend rejected the email to ${to}: ${error.message}`);
    return;
  }

  if (env.NODE_ENV === "production" && !warnedAboutOutbox) {
    warnedAboutOutbox = true;
    log.warn("EMAIL_TRANSPORT=outbox in production: emails are written to disk, not delivered");
  }
  await writeToOutbox(email);
}
