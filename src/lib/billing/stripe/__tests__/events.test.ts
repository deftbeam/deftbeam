import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { STRIPE_WEBHOOK_EVENTS } from "../events";

// An endpoint made by hand from a list missing an event loses it without a trace: Stripe never
// sends it, so a refund, say, changes nothing here.
it("docs/billing.md lists every event the webhook handles", () => {
  const docs = readFileSync("docs/billing.md", "utf8");
  expect(STRIPE_WEBHOOK_EVENTS.filter((event) => !docs.includes(`\`${event}\``))).toEqual([]);
});
