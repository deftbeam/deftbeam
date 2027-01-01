# Billing

Each **organization** has one subscription. Owners and billing managers manage it in Settings >
Billing; admins see it. An admin who should pay too gets "Can manage billing" in Settings >
Members.

## How it works

- **Plans** are defined once in `src/config/plans.ts`: limits, display prices, support
  level, pricing model (`flat` or `perMember`) and free trial length. Names and descriptions are
  translated, under `plans` in `src/i18n/messages/`. The pricing page, billing page and limit
  checks all read it.
- **Limits** are checked on the server with `can(plan, "projects", used)`, where `plan` comes
  from `getEntitlements(organization.id)`. Code never compares plan names.
- **Plans outside a subscription:** a billing module can give an organization a plan by other
  means (an operator giving one by hand, say) through `grantedPlan` in
  `src/lib/billing/extensions.ts`. The higher of that plan and the subscription's applies until
  the grant ends (`planInEffect()`), and Settings > Billing says until when. Whoever subscribes
  to that plan, or a smaller one, before then keeps the days left: the first payment is taken when
  they end (`trialDaysFor()`). None are listed in a fresh copy.
- **Checkout and plan changes:** checkout is the provider's; plan changes are made in the app
  with the provider's `planChange` (Stripe and Paddle have one): "Switch to …" opens
  `/settings/billing/change`, which shows what the provider says the change costs and makes it
  only when the person confirms ("Changing plans", below). The provider's customer portal is for
  canceling, payment methods and invoices; it opens in a new tab (`PortalLink`), since some
  portals have no link back.
- **Only the billing event processing changes a subscription in the database**
  (`applyBillingEvent()` in `src/features/billing/apply-event.ts`, around `process-event.ts`),
  always from the provider's current state: the webhook (`src/app/api/billing/webhook/route.ts`)
  calls it with what the provider reports, and a repair can call it with a subscription re-read
  from the provider (`readSubscription`, Stripe's; the local provider keeps no subscriptions to
  re-read). Returning from checkout grants nothing by itself: the billing page reads that checkout
  back from the provider (`readCheckout`, by the `checkout_id` the provider adds to the success
  URL) and processes its subscription the same way, once, if it belongs to the organization. So
  the plan shows at once, even locally without forwarding webhooks (`stripe listen`), which
  renewals, cancellations and failed payments still need. Without it (the local provider, Paddle)
  the page waits for the webhook and refreshes itself.
- **Every event is processed exactly once**: its ID is stored in the same transaction as its
  effect, so duplicate deliveries are skipped and a failure is rolled back for the provider to
  retry.
- **Events can arrive out of order**, so for subscription events each provider reads the
  subscription's current state from its API instead of trusting the event's copy. Two can also be
  handled at the same moment, so `applyBillingEvent()` reads it again (`readSubscription`) after
  noting when the account was last written, and again if another event wrote it in between. An
  answer that's already old is never stored, and the database isn't held while the provider answers.
- **One customer, one subscription (Stripe).** The organization's Stripe customer is made and
  stored before its first checkout opens (`createCustomer`), so every checkout is for the same
  one. A new checkout first closes the ones left open, and opens nothing when a subscription is
  already paid. Two people paying within the same second can still make two: then the newest one
  that gives access counts, whichever an event is about, and the server's log says
  `paying for more than one subscription` with both IDs. Cancel and refund the extra one in the
  Dashboard.

| Situation             | What happens                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Payment fails         | Status becomes past due, everyone who sees billing gets an email, the plan stays active while the provider retries |
| Retries fail          | The provider cancels the subscription; the organization drops to Free                                              |
| Canceled              | The plan stays until the end of the paid period, then drops to Free                                                |
| Downgrade below usage | Existing data stays; new items are refused until usage is under the limit                                          |
| Delete organization   | Refused while the subscription renews; cancel it first                                                             |
| Purchase refunded     | A one-time purchase refunded in full, or a lost chargeback, is marked refunded and what it gave is taken back      |

## Using billing from a feature

A feature needs four files of `src/lib/billing/`:

| File              | What it gives                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `plans.ts`        | the plans (`PLANS`, `Limits`, `CURRENCY`, from `src/config/plans.ts`) and their helpers (`formatPrice()`); safe in client components |
| `entitlements.ts` | what a plan allows: `can()`, `canStore()`, `hasAccess()`, `planInEffect()`, `formatLimit()`                                          |
| `server.ts`       | server only: `getEntitlements(organization.id)`, `getBillingAccount()`, `countMembers()`, `countSeats()`                             |
| `types.ts`        | the provider interface and the subscription types                                                                                    |

The rest is how billing works inside: `stripe/` (the Stripe provider), `internal/` (event
processing, the stored subscription, the price catalog and IDs, the plan change policy), the
lists a billing module adds itself to (`provider.ts`, `setup-providers.ts`, `extensions.ts`) and
the local and no-billing providers (`local.ts`, `none.ts`). Only billing itself, its pages and
actions (`src/features/billing/`, Settings > Billing), `pnpm billing:setup` and the environment
check (`src/lib/env/schema.ts`) import from `internal/`: ESLint refuses it anywhere else
(`eslint.config.mjs`).

## Changing plans

One policy decides when a change takes effect and how it's billed, whichever provider you use
(`decideChange()` in `src/lib/billing/internal/plan-change-policy.ts`). The provider works out
the amounts; the app never calculates money itself.

| Change                                                      | Takes effect                  | Billed                                                                           |
| ----------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------- |
| To a higher plan (upgrade)                                  | Now                           | The prorated difference, charged now                                             |
| Monthly to yearly                                           | Now; a yearly period starts   | The year, less the unused part of the month, charged now                         |
| A monthly subscription to a lower plan                      | Now                           | The difference credited on the next invoice                                      |
| A yearly subscription to a lower plan, or yearly to monthly | At the end of the paid period | The renewal bills the new plan; nothing is credited, so no credit is left unused |
| To Free                                                     | At the end of the paid period | Nothing: it's canceling, in the customer portal                                  |
| Any change during a free trial                              | Now; the trial continues      | Nothing until the trial ends                                                     |
| To a plan above one given by hand, while its days are free  | —                             | Refused until those days end, or support makes it: they were given for that plan |
| Any change while a payment is due                           | —                             | Refused until the payment method is updated                                      |
| Any change after canceling, before the end                  | —                             | Refused until the subscription is resumed (customer portal, or support)          |

"Higher" is each plan's `rank` in `config/plans.ts`, not its price: a per-member plan for one member can
cost less than a flat plan below it and still be an upgrade. A credit worth months (a yearly
plan's downgrade) is what the period end avoids: it would wait up to a year to be used, and a
cancellation would leave it stranded.

How it's carried out: "Switch to …" opens `/settings/billing/change`, which asks the provider
what the change costs now (Stripe's preview invoice, Paddle's preview), with the member count for
a per-member plan, and makes it only when the person confirms ("Confirm and pay $X"). Both go by the
subscription as the provider has it at that moment (`currentSubscription()`), not by the stored copy:
just after a trial ends, that one still says `trialing` until the webhook arrives. If how the change is
billed is no longer what the page showed, confirming shows the page again with the new price. When the
provider can't give a price (an outage, a price archived in its dashboard), the page says so and
nothing can be confirmed; the error is logged and reported.

With Stripe, a change charged now waits until it's paid (`payment_behavior: pending_if_incomplete`).
When the customer's bank asks for a confirmation (3-D Secure) or declines the card, they go to
the invoice's page at Stripe to confirm or pay with another card. The plan changes once that
payment arrives, by the webhook; an invoice left unpaid is dropped by Stripe within a day, the
plan stays, and choosing the change again starts over with a new invoice. No "payment failed"
email goes out for it, since the plan they have is still paid for. Try it with Stripe's test card
`4000 0027 6000 3184`, which always asks for the confirmation. Stripe allows this for cards,
wallets and [some other payment methods](https://docs.stripe.com/billing/subscriptions/pending-updates);
for a subscription paid another way (a bank debit), make the change in Stripe's dashboard.

A change made is read back from the provider
(`readSubscription`) and stored before Billing shows, the way the return from checkout is, so it
doesn't wait for the webhook (or `stripe listen` locally); the webhook that follows stores the same
state, and stores it on its own if the read-back failed. A change that waits for the period end isn't made
there: the page says so and offers to email support, who make it at the provider for the renewal.

Stripe's customer portal doesn't switch plans: it decides upgrade or downgrade by price at the
current quantity, so it would put off Business for two members ($24) as cheaper than Pro ($19)
and price it for one. `pnpm billing:setup` sets the portal up without plan switching
(`STRIPE_PORTAL_CONFIGURATION`).

When someone wants a change the policy doesn't offer (a refund for unused time, a yearly plan's
downgrade made now), support decides and makes it in the provider's dashboard; the webhook brings
it into the app.

## Trials and per-member pricing

The plan model supports both, but the default plans don't use them: every plan has
`pricing: "flat"` and `trialDays: 0`.

**Test or real.** Next to the buttons that lead to a payment, `PaymentMode`
(`src/features/billing/components/payment-mode.tsx`) says whether real money moves, from the
provider's `testMode`: true for Stripe's `sk_test_` and `rk_test_` keys and for the local provider.
A key it doesn't recognize counts as real, so a real charge is never announced as a test. Put it
beside any new button that takes a payment.

**Free trials.** Give a plan `trialDays` and its checkout starts with a free trial, once per
organization (`trialDaysFor()`): an organization that has had a subscription before, even a
canceled one, pays from the start (unless a plan given by hand still has days left, above). The pricing cards and the checkout button then mention the
trial. During the trial the status is `trialing`, which unlocks the plan like `active`, and
Settings > Billing shows when it ends. Trial state comes from the webhook like every other
status. No "your trial ends soon" email is included.

With Stripe, checkout passes the trial length and still collects a card, so the subscription
turns into a paid one when the trial ends unless it's canceled. To start trials **without a
card**, add `payment_method_collection: "if_required"` to the checkout session in `stripe.ts`,
and `trial_settings: { end_behavior: { missing_payment_method: "cancel" } }` to its
`subscription_data`, so trials without a card end instead of failing to charge.

**Seats.** The plan's member limit counts members and pending invitations, except viewers:
`countSeats()` and `countMembers()` in `src/lib/billing/server.ts` leave them out, so a
viewer can be invited past the limit. Giving a viewer another role checks the limit first.

**Per-member pricing.** A plan with `pricing: "perMember"` is billed for each member (viewers
are free): its price
in `config/plans.ts` and at the provider is the price of one member, and checkout starts with the
current member count (`billableQuantity()`). Settings > Billing shows the quantity as "Billed
for". Keeping the quantity in step when members join or leave is not included: it would be a
background job that counts members when it runs and calls the provider's `updateQuantity()`,
never something set from a request. Until you add one, keep plans flat.

## The local provider (default)

With `BILLING_PROVIDER=local`, checkout and the customer portal are test pages inside the app
(`src/app/[locale]/billing/local`). They send signed webhooks to the same endpoint Stripe uses,
so the whole flow works without a provider account. The portal can also simulate a failed
payment and a successful retry, and, for a plan with a trial, the trial ending.

It only works when `NEXT_PUBLIC_APP_URL` is localhost; the app refuses to start otherwise, so a
deployed site can't end up taking "payments" through it.

## Running without billing

With `BILLING_PROVIDER=none` nothing can be bought: every organization stays on the Free plan and
its limits apply as usual. Settings > Billing shows the plans without checkout buttons, tells
owners and billing managers that payments aren't set up, and the checkout and portal actions refuse on the
server too (`src/lib/billing/none.ts`). The webhook endpoint answers every request with 400.

It's for a deployment before payments are set up, such as a first deploy (see deployment.md,
"Deploy in five minutes"). When Stripe is ready, set `BILLING_PROVIDER=stripe` and its variables and redeploy;
organizations simply start on Free.

## Connecting Stripe

### Setting up the prices

One command creates the products and prices from `config/plans.ts` in your Stripe account:

1. Put the **test mode** secret key (Dashboard > Developers > API keys) in `.env` as
   `STRIPE_SECRET_KEY`, and set `BILLING_PROVIDER=stripe`.
2. Run:

   ```bash
   pnpm billing:setup --write
   ```

   It creates a product per plan (Pro, Business) and a monthly and a yearly price for each, with
   the amounts in `config/plans.ts`, sets up the Customer Portal (payment methods, invoices, canceling at the period end; no plan
   switching), and adds
   `STRIPE_PRICE_*` and `STRIPE_PORTAL_CONFIGURATION` to `.env`. Without `--write` it prints the
   variables instead. It never changes a variable that already has a value, except one naming a
   price checkout refuses: archived, under a product archived in the Dashboard (its prices stay
   "active" there, yet checkout says "its product is not active"), or not in this account.
   Without `--write` the script names those beside the price to use and exits with an error.

3. Once the app has its public address, add the webhook endpoint the same way:

   ```bash
   pnpm billing:setup --webhook https://app.yourdomain.com/api/billing/webhook
   ```

   It subscribes the endpoint to the events the app handles and prints the signing secret for
   `STRIPE_WEBHOOK_SECRET` (Stripe shows it only when the endpoint is created). Locally, use
   `stripe listen` instead (below).

Running it again is safe: each price is found by its lookup key (`deftbeam_pro_monthly`, from
`site.name` in `src/config/site.ts`), nothing is created twice, and the portal is kept up to
date. It also checks the prices your `.env` names, which are what customers are charged: one
made by hand in the Dashboard can have any amount, while the app shows the `config/plans.ts` one. When
any price differs from `config/plans.ts`, it says which and exits with an error. A Stripe price can't be changed, so
`--replace deftbeam_pro_monthly` creates a new one and moves the lookup key to it; put its ID in
`STRIPE_PRICE_PRO_MONTHLY`. Existing subscribers stay on the old price until you move them in the
Dashboard, and keep their plan: the command writes `plan_id` (`pro`) in the metadata of each
plan's product, which tells the app the plan of a price it no longer lists. Live keys work only with `--live`, after the command lists what it will create and
you confirm.

Prices are in US dollars. To sell in another currency, change `CURRENCY` in `config/plans.ts` before
running the command: pages, the prices it creates and usage charges all read it. A price that
already exists in another currency counts as different, so replace it as above. Amounts in
`plans.ts` are in the currency's smallest unit, as providers take them: `1900` is $19.00 in `USD`
or `EUR`, but ¥1,900 in `JPY` and `KRW`, which have no decimals, so write yen as yen
(`formatPrice()` shows each currency with its own decimals).

Features that sell something of their own add their prices to `catalogExtensions` in
`src/lib/billing/internal/catalog.ts`, and the command sets them up too.

### Taxes with Stripe

With Stripe you're the seller, so sales tax and VAT are yours to charge. `STRIPE_TAX=true` turns
on Stripe Tax at checkout, for plans and one-time purchases alike:

- tax is calculated from the customer's billing address, which checkout then requires;
- business customers can enter a tax ID (a VAT number), which appears on their invoices;
- an existing customer's address and name are updated from what they enter, so the tax and the
  invoice match.

Before turning it on:

1. In the Dashboard, set up Stripe Tax (Settings > Tax): your business address, the places where
   you're registered to collect tax, and the default tax behavior (whether prices include tax).
   The prices `pnpm billing:setup` creates follow that default.
2. In the Customer Portal settings, allow customers to update their tax ID and billing address.
3. In test mode, buy a plan and a one-time product with an address in a place where you're
   registered, and check the tax on the invoice. Then check the next invoice after a renewal and
   one with usage charges (`chargeOnNextInvoice()`): Stripe's docs don't say plainly that
   subscriptions and invoice items added later keep automatic tax, so confirm it in your account.

Turning it on applies to new checkouts only: Stripe doesn't change existing subscriptions.
Leave it off (the default) if you don't collect tax yet, or if you sell through Paddle, which is
the merchant of record and handles tax itself.

### By hand

1. **Create the prices.** In the Stripe Dashboard (test mode), create two products, Pro and
   Business, each with a monthly and a yearly recurring price. Match the amounts in
   `config/plans.ts`, or change `config/plans.ts` to match. Give each product the metadata
   `plan_id` with its plan's ID (`pro`, `business`), so subscribers keep their plan when you
   replace a price.
2. **Configure the Customer Portal** (Settings > Billing > Customer portal): allow updating
   payment methods, viewing invoices and canceling at the end of the period; leave plan
   switching off (plans change in the app, "Changing plans", above).
3. **Add the webhook endpoint** `<NEXT_PUBLIC_APP_URL>/api/billing/webhook` with these events:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `invoice.payment_failed`, `charge.refunded`,
   `charge.dispute.closed` (`STRIPE_WEBHOOK_EVENTS` in `src/lib/billing/stripe/events.ts`).
4. **Set the environment:**

   ```bash
   BILLING_PROVIDER=stripe
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRICE_PRO_MONTHLY=price_...
   STRIPE_PRICE_PRO_YEARLY=price_...
   STRIPE_PRICE_BUSINESS_MONTHLY=price_...
   STRIPE_PRICE_BUSINESS_YEARLY=price_...
   ```

Customers can enter a discount code at checkout: create a coupon with a promotion code in the
Stripe Dashboard. Checkout accepts it without changes to the app, for plans and one-time purchases
alike; a purchase a code makes free is recorded like a paid one.

A restricted key instead of the secret key needs write access to customers, checkout sessions,
subscriptions and the customer portal, and read access to products and prices.

**Testing locally with Stripe:** install the [Stripe CLI](https://docs.stripe.com/stripe-cli), run
`stripe login` once, then leave this running in a terminal of its own, with the port from
`NEXT_PUBLIC_APP_URL` in place of 3000 if yours differs:

```bash
stripe listen --all-snapshot --forward-to localhost:3000/api/billing/webhook
```

Put the signing secret it prints (`whsec_...`) in `.env` as `STRIPE_WEBHOOK_SECRET` and restart
`pnpm dev`. "must specify events to forward" means `--all-snapshot` is missing; a CLI older than
1.51 doesn't know that option: update it, or leave it out. Pay with the test card `4242 4242 4242 4242`,
any future date and any CVC. Note that `BILLING_PROVIDER=stripe` with a localhost app URL is
allowed, so this works.

**Going live:** repeat the steps in live mode. Live mode has its own keys, prices and webhook
signing secret.

**Checking it live without spending money.** Test everything in test mode first (`sk_test_` keys,
the card above): test mode and live mode run the same code, so a live check only has to prove the
live keys, prices and webhook are right. For that, don't pay and refund: Stripe keeps its
processing fee on a refund. Use a code that makes the first payment free instead:

1. In live mode, create a coupon of **100% off, once**, and a promotion code for it limited to
   **1 redemption**, expiring an hour or a day later, so nobody else can use it.
2. On the live site, sign in with an account of your own, start a checkout for a paid plan, enter
   the code and pay with a real card. It's charged nothing.
3. Check that the plan shows as active in Settings > Billing, and that the webhook's deliveries in
   the Stripe Dashboard were answered with `200`.
4. Open "Manage billing" and cancel the subscription (or cancel it immediately in the Stripe
   Dashboard), and check that the organization goes back to Free once the cancellation takes
   effect. Archive the coupon.

A one-time purchase is checked the same way, with a second code. Only a refund can't be checked
without a real payment: if you need to, buy the cheapest thing you sell and refund it, which costs
that payment's processing fee.

## Adding a limit or a plan

**A new limit** (say, reports): add it to `Limits` and to every plan in `config/plans.ts`, then check
it with `can(plan, "reports", used)` wherever usage grows.

**A new paid plan** (say, Enterprise):

1. `config/plans.ts`: add it to `PAID_PLAN_IDS` and `PLANS`, with its `pricing` and `trialDays`.
2. `src/lib/env/schema.ts`: add `STRIPE_PRICE_ENTERPRISE_MONTHLY` and `_YEARLY` to the schema
   and to `STRIPE_KEYS`.
3. `src/lib/billing/provider.ts`: add the two prices to Stripe's `prices` map.
4. `.env.example`: document the new variables.
5. `src/i18n/messages/<locale>/core.json`: its name and description under `plans.enterprise`,
   for every language.
6. Stripe: run `pnpm billing:setup --write` to create its prices. The Customer Portal needs no
   change: plan switching stays off there ("Changing plans", above).

TypeScript flags any place that still needs the new plan.

## Plans sold by your sales team

A plan you sell through conversations rather than at checkout (an Enterprise plan with a
negotiated price) goes in `SALES_PLAN_IDS` instead of `PAID_PLAN_IDS`, with `price: null` and the
limits it unlocks. Its card on the pricing page and in Settings > Billing shows "Custom" and a
"Contact sales" link to `site.supportEmail`; no checkout is offered. Deftbeam has none by default.

To put an organization on it:

1. In Stripe, create one product for the plan (say "Enterprise") and list it once in
   `STRIPE_SALES_PRICES` as `product_id=plan`: `STRIPE_SALES_PRICES=prod_123=enterprise`. Each
   deal is then a recurring price you add to that product, at whatever amount and interval was
   agreed, with no settings change or restart. A single price can be listed instead
   (`price_456=enterprise`), and entries are comma-separated; a price's own entry wins over its
   product's. The environment check refuses a plan that isn't in `SALES_PLAN_IDS`.
2. Create the subscription on that price for the organization's customer (or a new one), with
   the organization's ID in the subscription's metadata as `organizationId`, the way checkout
   does.
3. The webhook reads the subscription back and moves the organization to the plan; the interval
   comes from the price. Canceling, failed payments and the Customer Portal then work as for any
   plan.

Locally, the test portal (Settings > Billing > Manage billing, with any plan) can switch to a
sales-led plan, so its limits can be tried without an account.

## One-time purchases

For something an organization buys once outside its subscription (a pack of credits, a report),
the providers have `createPurchaseCheckout()`: pass a `PurchaseProduct` (an ID, the units it
grants, the price shown and the provider's one-time price ID in `priceIds`, such as
`{ stripe: "price_..." }`) and send the person to the URL it returns. Before opening anything,
checkout reads that price back from the provider and refuses unless it is `priceCents` in
`CURRENCY`, paid once (`checkPurchasePrice()` in `src/lib/billing/purchase-price.ts`), so a price
ID pointing at another product's price can't charge a different amount than the page showed. A
restricted Stripe key therefore needs to read prices. Nothing is granted from the success page: the webhook reports `purchase.completed`, and
processing records it in `billing_purchase`, once per purchase (Stripe's checkout session), in
the same transaction as the event. Stripe's session is read back from its API, and only a paid
one counts; payments that settle later arrive as `checkout.session.async_payment_succeeded`, so
subscribe the webhook to that event too. The row also keeps what was charged (`amountCents`, after
discounts and before tax) and its `currency`, so changing a price later doesn't change what past
purchases cost. Both are null for purchases from before this was kept.

**Refunds and chargebacks take a purchase back.** A refund in full (`charge.refunded`) or a lost
dispute (`charge.dispute.closed`) is read back from Stripe and recorded on the purchase's row
(`refundedAt`, `refundReason`), once, even if it arrives before the purchase itself. Partial
refunds are goodwill gestures and change nothing, and so does a dispute that's still open or that
you won. Refunds of subscription payments aren't handled here: the subscription's own events say
what the organization has.

What a purchase's units mean is up to the feature that sells it, which reads `billing_purchase`
for its organization and counts only rows without `refundedAt`. The local provider's test checkout supports purchases, so the flow works
without an account. Deftbeam itself sells nothing this way; the table stays empty until you add a
product.

## Charges on the next invoice

For a one-off amount billed with the subscription (usage beyond what a plan includes, a setup
fee), `chargeOnNextInvoice()` adds it to the subscription's next invoice: on Stripe an invoice
item, sent with an idempotency key so a retried call adds it once. The local provider accepts it
without billing anything. Whoever calls it records what was charged, so it isn't charged twice.

## Adding another provider

Everything provider-specific is in `src/lib/billing/stripe/stripe.ts`, behind the `BillingProvider`
interface in `types.ts`. To add another provider, implement that interface (including
`updateQuantity`, for per-member plans), translating its webhooks into the five `BillingEvent` types (`ignored` for any it doesn't
handle) and reading the subscription's current state, with its quantity and trial end, from its
API. Add its variables in an env module (see `src/lib/env/module.ts`), listed in `ENV_MODULES`
in `src/lib/env/schema.ts` with its name in `billingProviders`, and its factory to `PROVIDERS`
in `provider.ts`. `stripe/__tests__/stripe.test.ts` shows the tests to write: signatures,
out-of-order events and each event type. The `add-billing-provider` skill (`.agents/skills/`) has
every step.

What the app does when a provider leaves out an optional member:

| Member                   | Without it                                                                      |
| ------------------------ | ------------------------------------------------------------------------------- |
| `createCustomer`         | The first checkout makes the customer, so two opened at once can both be paid   |
| `planChange`             | Plans change in the provider's customer portal, which shows the price itself    |
| `createPurchaseCheckout` | One-time purchases aren't offered                                               |
| `chargeOnNextInvoice`    | Charges on the next invoice aren't made                                         |
| `idempotentCharges`      | A charge that failed is marked failed for a person to check, never retried      |
| `readSubscription`       | No repair; the webhook's own read is stored, even when two events are racing it |
| `readCheckout`           | The plan shows when the webhook arrives, not as soon as the buyer is back       |

### Switching providers

Set `BILLING_PROVIDER` and the new provider's variables, then run `pnpm billing:setup --write`.
On a database the previous provider already wrote to (the local provider in development, then
Stripe), its organizations keep the plan it stored, and their trial counts as used, but its
customer and subscription IDs are never sent to the new provider (`accountAtProvider()` in
`src/lib/billing/entitlements.ts`), and Manage billing stays hidden until they subscribe at the new
one. After the local provider, their next checkout simply starts a new subscription. After a real
provider, an organization whose stored subscription still runs can't start one, so nobody pays twice
(`paysPreviousProvider()`): Settings > Billing says to contact you instead. A one-time purchase through the new provider before
then is recorded, but its customer isn't linked to an account that holds the previous provider's
subscription (the webhook's `saveCustomer` links a customer only to an account without one), so
each checkout until then may create another customer at the new provider. The new provider's
first subscription replaces that account whole. For a clean test of the new
provider, start from a new database. Customers who pay through the previous provider can't be
moved automatically (their cards and subscriptions are kept there): that's a migration you plan
with them.

**Letting them subscribe again.** The previous provider's webhooks are refused after the switch, so the
app doesn't hear that a subscription there ended: the organization keeps its plan and can't subscribe
until you say so. Cancel the subscription at the previous provider first, then mark it here (back up
the database first; with the ID the previous provider shows):

```sql
UPDATE billing_account SET status = 'canceled', updated_at = now()
WHERE provider = 'stripe' AND subscription_id = 'sub_...';
```

It takes the plan away at once, so do it when the paid time is over, or as they are about to subscribe.
