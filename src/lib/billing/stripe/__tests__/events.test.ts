import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { STRIPE_WEBHOOK_EVENTS } from "../events";

// An endpoint made by hand from a list missing an event loses it without a trace: Stripe never
// sends it, so a refund, say, changes nothing here.
it('docs/billing.md, "By hand", lists every event the webhook handles', () => {
  // Only that section: others name some of the events too, which would hide one missing here.
  const [, after = ""] = readFileSync("docs/billing.md", "utf8").split(/^### By hand$/m);
  const [steps] = after.split(/^##/m);
  expect(STRIPE_WEBHOOK_EVENTS.filter((event) => !steps.includes(`\`${event}\``))).toEqual([]);
});
