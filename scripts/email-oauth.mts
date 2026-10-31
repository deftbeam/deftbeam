// Gets the OAuth2 refresh token for sending mail from Gmail, Outlook.com or Microsoft 365:
//   pnpm email:oauth google
//   pnpm email:oauth microsoft [--tenant <tenant ID | consumers>]
// Needs SMTP_OAUTH_CLIENT_ID and SMTP_OAUTH_CLIENT_SECRET in .env (docs/email.md explains how to
// create them). Opens the provider's sign-in page, then prints the .env lines to add.
import { spawn } from "node:child_process";
import { parseArgs } from "node:util";

import nextEnv from "@next/env";

import { authorizeMailbox, CALLBACK_PATH, oauthProvider } from "../src/lib/email/oauth";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    tenant: { type: "string", default: "common" },
    port: { type: "string", default: "3999" },
  },
});

function exit(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

const name = positionals[0];
if (name !== "google" && name !== "microsoft") {
  exit("Usage: pnpm email:oauth google|microsoft [--tenant <tenant ID | consumers>] [--port 3999]");
}
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1024 || port > 65535) exit("--port must be 1024-65535.");

let provider;
try {
  provider = oauthProvider(name, values.tenant);
} catch (error) {
  exit(error instanceof Error ? error.message : String(error));
}

// Read directly rather than through the env schema: the schema rightly rejects
// SMTP_AUTH=oauth2 without a refresh token, which is what this command is for.
nextEnv.loadEnvConfig(process.cwd(), false, { info: () => {}, error: console.error });
const clientId = process.env.SMTP_OAUTH_CLIENT_ID;
const clientSecret = process.env.SMTP_OAUTH_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  exit(
    "Set SMTP_OAUTH_CLIENT_ID and SMTP_OAUTH_CLIENT_SECRET in .env first; docs/email.md shows\n" +
      `  how to create them. Register this redirect URI with the app:\n` +
      `  http://localhost:${port}${CALLBACK_PATH}`,
  );
}

function openBrowser(url: string) {
  console.log(`\nSign in with the mailbox that will send the app's emails:\n\n  ${url}\n`);
  const [command, ...args] =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["cmd", "/c", "start", '""', `"${url}"`]
        : ["xdg-open", url];
  // Best effort: on a server without a browser, the printed link is enough.
  const child = spawn(command, args, {
    stdio: "ignore",
    detached: true,
    windowsVerbatimArguments: true,
  });
  child.on("error", () => {});
  child.unref();
  console.log("Waiting for the sign-in to finish (Ctrl+C to cancel)...");
}

let refreshToken: string;
try {
  refreshToken = await authorizeMailbox({
    provider,
    clientId,
    clientSecret,
    port,
    loginHint: process.env.SMTP_USER || undefined,
    openBrowser,
  });
} catch (error) {
  exit(error instanceof Error ? error.message : String(error));
}

const lines = {
  EMAIL_TRANSPORT: "smtp",
  ...provider.env,
  SMTP_AUTH: "oauth2",
  SMTP_USER: process.env.SMTP_USER || "<the address you just signed in with>",
  SMTP_OAUTH_REFRESH_TOKEN: refreshToken,
};
console.log("\n✔ Done. Put these lines in .env (replacing any existing ones):\n");
for (const [key, value] of Object.entries(lines)) console.log(`${key}=${value}`);
console.log(
  "\nSet EMAIL_FROM to the same address as SMTP_USER, then try it:\n\n" +
    "  pnpm email:test you@example.com\n\n" +
    "Keep the refresh token secret: it can send email as this mailbox.\n",
);
