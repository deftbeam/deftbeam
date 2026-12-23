---
name: add-billing-provider
description: Add a payment provider behind the `BillingProvider` interface, with signed, idempotent webhooks that re-read the subscription from the provider's API, its environment variables, `pnpm billing:setup` support and the tests for duplicate and out-of-order events. Use when asked to support a new payment provider or replace Stripe.
---

# Add a billing provider

Billing is the one area where a mistake costs real money, so the rules are fixed: the webhook is
the **only** source of truth for subscription state, its signature is verified, processing is
idempotent (processed event IDs stored in the same transaction as their effects), and every event
re-reads the subscription's current state from the provider's API because events arrive out of
order. Only `src/lib/billing/` imports the provider's library.

## 0. Before you start

- Read `docs/billing.md` ("How it works", "Adding another provider") and `AGENTS.md` ("Billing
  (non-negotiable)", "Dependencies").
- Read `src/lib/billing/types.ts` (the interface), `src/lib/billing/stripe/stripe.ts` (the reference
  implementation) and `src/lib/billing/internal/process-event.ts` (what happens with each event).
- Check the provider's current API docs and, if you use its SDK, that the SDK meets
  `docs/dependencies.md` (stable, maintained, no high advisories, permissive license). Without
  one, its HTTP API over `fetch` is fine.
- Ask if it's unclear whether the provider supports trials, per-member quantities or one-time
  purchases: plans that use them must refuse to start with it, not silently lose them.

## Steps

1. **The provider:** `src/lib/billing/<name>.ts` implementing `BillingProvider`
   (`src/lib/billing/types.ts`), with `stripe.ts` as the model:
   - `id` equal to its `BILLING_PROVIDER` value (it's stored on every record);
   - checkout and the customer portal; `planChange` (`preview` and `apply`, never billing a free
     trial; a change that waits for a payment returns its page as `paymentUrl`) if the provider's
     portal can't switch plans;
     `updateQuantity` for per-member plans; `createPurchaseCheckout` and `chargeOnNextInvoice`
     only if one-time purchases or invoice charges are wanted (`createPurchaseCheckout` reads its
     price from the provider and passes it to `checkPurchasePrice()` before creating anything,
     as `stripe.ts` does), with `idempotentCharges: true`
     only if the provider adds a charge sent twice with one idempotency key once (left out, a
     failed charge isn't retried);
   - `parseWebhook`: verify the signature and throw `WebhookSignatureError` when it fails (the
     route answers 400 for that alone; any other error is a 500 and the provider retries), then
     translate the event into one of the five `BillingEvent` types, `ignored` for everything
     the app doesn't handle.
   - **The snapshot**, read back from the provider's API, never from the event: every field of
     `SubscriptionSnapshot`, with `status` in Stripe's words (`active`, `trialing`, `past_due`,
     `canceled`; `ACCESS_STATUSES` in `src/lib/billing/entitlements.ts` decides access). Map
     the provider's own statuses onto these; one passed through as-is cuts customers off.
   - **The plan** from the price with `planForPrice` / `salesPlanForPrice`, else from its
     product with `planForProduct`, so a replaced price keeps its subscribers' plan
     (`src/lib/billing/internal/price-ids.ts`), throwing on an unknown price so the webhook fails and is
     retried, as Stripe's does.
   - **The organization:** checkout stores `organizationId` on the provider's subscription
     (metadata or custom data); the snapshot reads it back and throws when it's missing.
   - **Event IDs** are the shared primary key of `billing_event`: unique across providers and the
     same on every retry of one event. A provider without delivery IDs needs a derived one.
2. **Its variables:** an env module (`src/lib/env/module.ts`; plain TypeScript with relative
   imports, since `next.config.ts` loads it) listed in `ENV_MODULES` in `src/lib/env/schema.ts`,
   with its name in `billingProviders`: the list adds its variables to the schema and `Env`. Its `check()` requires the keys when `BILLING_PROVIDER` is this provider
   (Stripe's `STRIPE_KEYS` loop shows how), and refuses plans it can't serve (trials,
   `perMember`) if the provider lacks them: no existing check does this for you. Price IDs per
   plan and interval, an optional `<NAME>_SALES_PRICES` with the exported `salesPrices`
   validator, and every variable in `.env.example`, including the `BILLING_PROVIDER` comment.
3. **Register it:** its factory in `PROVIDERS` in `src/lib/billing/provider.ts`. No new webhook
   route: the existing one uses whichever provider is configured.
4. **Its origins:** a CSP entry beside `src/lib/billing/stripe/csp.ts`, listed in
   `src/lib/security/csp-sources.ts`, whenever checkout or the portal is reached by a redirect
   (`form-action`, as Stripe's hosted pages need) or loads a script or frame. Copy its test in
   `src/lib/security/__tests__/csp.test.ts`.
5. **Setup:** an adapter implementing `ProviderSetup` (`src/lib/billing/internal/setup.ts`) beside
   `src/lib/billing/stripe/setup.ts`, listed in `src/lib/billing/setup-providers.ts`. It finds
   prices again by each `CatalogPrice` key (so a second run creates nothing), creates the webhook
   endpoint for `--webhook` with its event list (mirror `src/lib/billing/stripe/events.ts`), and
   uses relative imports only (the script runs outside Next.js).
6. **Text that names Stripe:** the "not set up" messages in every language's `core.json`, the
   provider's line in `pnpm dev:doctor` (a `DoctorModule` with `billingProviders` in
   `scripts/doctor/modules.mts`), and anything else `grep -ri stripe src scripts` shows outside
   `stripe*.ts`.
7. **Docs:** a "Connecting <name>" section in `docs/billing.md` (account, keys, webhook URL and
   events, test mode), and a `CHANGELOG.md` entry with upgrade notes for the new variables.

The local provider stays the default and must stay unusable on a real domain: never weaken the
check in `src/lib/env/schema.ts`.

## Tests

Use recorded payloads, not the network.

- `src/lib/billing/__tests__/<name>.test.ts`, copying
  `src/lib/billing/stripe/__tests__/stripe.test.ts`: a bad or missing signature is refused; each
  event type maps to the right `BillingEvent`; a stale event still produces the API's current state;
  an unknown price and a missing `organizationId` fail loudly; trials, quantity and cancellation;
  `updateQuantity`; `idempotentCharges` if it's set. A configuration the provider can't serve (plans
  with trials it can't start) is refused by its env module's `check()`, with a test.
- The setup adapter, copying `src/lib/billing/stripe/__tests__/setup.test.ts`: a fake client, a
  second run that creates nothing, the webhook's events.
- `src/lib/billing/internal/__tests__/process-event.test.ts` doesn't depend on the provider and
  already covers duplicates and rollbacks; it must keep passing, with no new cases needed.

## Done when

- `pnpm check` passes with the new tests.
- `pnpm test:e2e e2e/billing.spec.ts` still passes on the local provider (the money path).
- One manual run in the provider's test mode: subscribe, change plan, cancel, each reaching the
  app through the webhook; a second `pnpm billing:setup --provider <name>` creates nothing.
  Record what you saw in your report, and say plainly if you couldn't run it.

## Mistakes to avoid

- Trusting the event's copy of the subscription: events arrive out of order. Read it back.
- Granting access on the checkout success redirect: only the webhook does.
- Storing the event ID in a separate transaction from its effects: a crash between them processes
  it twice or never.
