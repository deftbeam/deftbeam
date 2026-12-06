// Sends one test email with the app's own email code and settings: `pnpm email:test you@example.com`.
// Run it after setting up SMTP or Resend (docs/email.md) to see delivery work, or to find out
// why it doesn't, before a real user waits for a confirmation email.
import nextEnv from "@next/env";

import { deliverEmail } from "../src/lib/email/deliver";
import { explainEmailError } from "../src/lib/email/diagnose";
import { smtpOptions } from "../src/lib/email/smtp";
import { ActionEmail } from "../src/lib/email/templates/action-email";
import { parseEnv } from "../src/lib/env/schema";

const to = process.argv[2];
if (!to || !to.includes("@")) {
  console.error("Usage: pnpm email:test you@example.com");
  process.exit(1);
}

nextEnv.loadEnvConfig(process.cwd());

let env;
try {
  env = parseEnv(process.env);
} catch (error) {
  console.error(`\n✖ ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}

if (env.EMAIL_TRANSPORT === "smtp") {
  const { host, port, secure } = smtpOptions(env);
  const security = secure ? "TLS" : "STARTTLS";
  console.log(`Sending through ${host}:${port} (${security}) as ${env.SMTP_USER ?? "no login"}...`);
} else {
  console.log(`Sending with EMAIL_TRANSPORT=${env.EMAIL_TRANSPORT}...`);
}

try {
  await deliverEmail(env, {
    to,
    subject: "Test email",
    react: ActionEmail({
      lang: "en",
      pasteLink: "Or paste this link into your browser:",
      preview: "Your email settings work.",
      heading: "Your email settings work",
      body: `This test was sent with EMAIL_TRANSPORT=${env.EMAIL_TRANSPORT} from EMAIL_FROM=${env.EMAIL_FROM}.`,
      actionLabel: "Open the app",
      actionUrl: env.NEXT_PUBLIC_APP_URL,
      footnote: "You received this because someone ran pnpm email:test with your address.",
    }),
  });
} catch (error) {
  console.error(`\n✖ ${error instanceof Error ? error.message : String(error)}`);
  const hint = explainEmailError(error);
  if (hint) console.error(`\n  ${hint}`);
  console.error("");
  process.exit(1);
}

console.log(
  env.EMAIL_TRANSPORT === "outbox"
    ? "\n✔ Written to .outbox/ (EMAIL_TRANSPORT=outbox doesn't deliver; see docs/email.md).\n"
    : `\n✔ Sent to ${to}. Check the inbox, and the spam folder the first time.\n`,
);
