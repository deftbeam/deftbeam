// Creates or finds the payment provider's products and prices from src/config/plans.ts, sets
// up its customer portal where it has one, and prints the variables to set: `pnpm billing:setup`.
// Safe to run again. Exits with an error when a price the app would charge differs from
// config/plans.ts, so a mismatch isn't missed. docs/billing.md, "Setting up the prices".
//
//   --write            add the variables to .env (never changes one that already has a value,
//                      except a price checkout refuses: archived, or under an archived product)
//   --webhook <url>    also create the webhook endpoint, e.g. https://app.example.com/api/billing/webhook
//   --provider <name>  stripe (default: BILLING_PROVIDER)
//   --replace <key>    replace a price whose amount differs from config/plans.ts (repeatable)
//   --live             allow live keys (real money), after confirming
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

import nextEnv from "@next/env";

import { billingCatalog, describePrice } from "../src/lib/billing/internal/catalog";
import { SETUP_PROVIDERS } from "../src/lib/billing/setup-providers";

import { withVariables } from "./billing-setup/env-file.mjs";

const { values: args } = parseArgs({
  options: {
    write: { type: "boolean", default: false },
    webhook: { type: "string" },
    provider: { type: "string" },
    replace: { type: "string", multiple: true, default: [] },
    live: { type: "boolean", default: false },
  },
});

function stop(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

nextEnv.loadEnvConfig(process.cwd());
const env = process.env;
const providerName = args.provider ?? env.BILLING_PROVIDER ?? "";
const provider = SETUP_PROVIDERS[providerName];
if (!provider) {
  stop(
    `Which provider? BILLING_PROVIDER is "${providerName || "unset"}". Run it with --provider ${Object.keys(SETUP_PROVIDERS).join(" or --provider ")}.`,
  );
}
const missing = provider.missing(env);
if (missing) stop(missing);
if (args.webhook && !/^https:\/\//.test(args.webhook)) {
  stop("--webhook needs the app's public https:// address, ending in /api/billing/webhook.");
}

const catalog = billingCatalog(providerName);
if (provider.isLive(env)) {
  if (!args.live) {
    stop(
      `These are ${providerName}'s live keys (real money). Run it in test mode first; when you're ready, add --live.`,
    );
  }
  console.log(`\nLive mode. This creates, where they don't exist yet:\n`);
  for (const price of catalog) {
    console.log(`  ${price.product.name}: ${describePrice(price.amountCents, price.interval)}`);
  }
  if (args.webhook) console.log(`  a webhook endpoint for ${args.webhook}`);
  if (!process.stdin.isTTY) stop("Live mode asks for confirmation, so run it in a terminal.");
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await readline.question("\nType yes to go on: ");
  readline.close();
  if (answer.trim().toLowerCase() !== "yes") stop("Nothing was created.");
}

console.log(`\nSetting up ${providerName} (${catalog.length} prices)...\n`);
const result = await provider
  .run(env, catalog, { replace: args.replace, webhookUrl: args.webhook })
  .catch((error: unknown) =>
    // Usually a wrong or restricted key; what was created before it stays, and a rerun finds it.
    stop(
      `${providerName} refused: ${error instanceof Error ? error.message : String(error)}\n` +
        `Check the key in .env (it needs to create products, prices and webhook endpoints), then run this again.`,
    ),
  );

const STATUS = { found: "found", created: "created", replaced: "replaced (new price)" };
for (const { price, id, status } of result.prices) {
  console.log(
    `  ${price.product.name}, ${describePrice(price.amountCents, price.interval)}: ${STATUS[status]} ${id}`,
  );
}

if (result.differences.length) {
  console.log(`\n${result.differences.length} price(s) differ from config/plans.ts:`);
  for (const { price, provider: actual, id, configured, variable } of result.differences) {
    const which = configured ? `the price ${variable} names` : `${providerName}'s ${price.key}`;
    console.log(
      `  ${which} is ${actual} (${id}); config/plans.ts says ${describePrice(price.amountCents, price.interval)}`,
    );
  }
  if (result.differences.some((difference) => difference.configured)) {
    console.log(
      `\n  The app charges the prices in your environment and shows the config/plans.ts amounts. Point` +
        `\n  each variable above at the price this run found (or remove it and run again with` +
        `\n  --write), or change config/plans.ts to match.`,
    );
  }
  console.log(
    `\n  A price can't be changed once created. To charge the config/plans.ts amount, run again with` +
      `\n  --replace <key> for each one: it creates a new price and moves the key to it. Existing` +
      `\n  subscribers stay on the old price until you move them (in ${providerName}'s dashboard, or by` +
      `\n  changing their subscription's price); new checkouts use the new one once its variable is set.` +
      `\n  Or change config/plans.ts to match ${providerName}.`,
  );
}

// Checkout refuses these, whatever config/plans.ts says: the app's buy buttons fail until they change.
if (result.unusable.length) {
  console.log(`\n${result.unusable.length} price(s) in your environment can't be bought:`);
  for (const { variable, id, reason, replacement } of result.unusable) {
    console.log(`  ${variable}=${id}: ${reason}. Use ${replacement}.`);
  }
  if (!args.write) console.log(`\n  Run again with --write to put these in .env.`);
}

const variables: Record<string, string> = Object.fromEntries(
  result.prices.map(({ variable, id }) => [variable, id]),
);
if (result.portal) {
  variables[result.portal.variable] = result.portal.id;
  console.log(
    `\nCustomer portal ${result.portal.status} (${result.portal.id}): payment methods, invoices and` +
      `\ncanceling at the period end; plans change in the app.`,
  );
}
if (result.webhook?.status === "created") {
  variables[result.webhook.variable] = result.webhook.secret;
  console.log(`\nWebhook endpoint created for ${result.webhook.url}.`);
} else if (result.webhook?.secret) {
  variables[result.webhook.variable] = result.webhook.secret;
  console.log(`\nA webhook endpoint for ${result.webhook.url} exists already; using its secret.`);
} else if (result.webhook?.status === "exists") {
  console.log(
    `\nA webhook endpoint for ${result.webhook.url} exists already (${result.webhook.id}). Its signing` +
      `\nsecret is shown only when it's created: copy it from ${providerName}'s dashboard into` +
      `\n${result.webhook.variable}, or delete the endpoint there and run this again.`,
  );
}

const lines = Object.entries(variables).map(([name, value]) => `${name}=${value}`);
if (!args.write) {
  console.log(`\nAdd these to your environment (or run again with --write to add them to .env):\n`);
  console.log(lines.map((line) => `  ${line}`).join("\n"));
  console.log("");
} else {
  const file = ".env";
  const before = existsSync(file) ? readFileSync(file, "utf8") : "";
  const changes = withVariables(
    before,
    variables,
    result.unusable.map((price) => price.variable),
  );
  if (changes.written.length) writeFileSync(file, changes.text);
  console.log(
    `\n${file}: ${changes.written.length ? `set ${changes.written.join(", ")}` : "nothing to add"}.`,
  );
  for (const { name, current, wanted } of changes.kept) {
    console.log(`  ${name} is already ${current}; left as it is (this run found ${wanted}).`);
  }
  console.log("");
}

// After printing and writing everything else, so a mismatch is the last thing said.
if (result.unusable.length && !args.write) {
  stop(`Checkout refuses the prices your environment names (above).`);
}
if (result.differences.length) {
  stop(
    `Prices differ from config/plans.ts (above): customers would be charged what the provider says.`,
  );
}
