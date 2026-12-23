---
name: add-plan-or-limit
description: Add a plan limit (members, projects, a new feature's records) or a new paid plan, defined once in `src/config/plans.ts` and checked with `can()`, with its prices created by `pnpm billing:setup`. Use when asked to change what plans include, add a limit, add or rename a plan, or change prices.
---

# Add a limit or a plan

Plans and their limits are defined once, in `src/config/plans.ts`. Code checks
**entitlements**, never plan names: `can(plan, "reports", used)` with `plan` from
`getEntitlements(organization.id)`. Subscription state comes only from the billing webhook. This
skill keeps both true.

## 0. Before you start

- Read `docs/billing.md` ("How it works", "Adding a limit or a plan") and `AGENTS.md`
  ("Billing (non-negotiable)").
- Ask if the requirement doesn't give each plan's value for the limit, or a new plan's prices and
  whether it has a trial.

## A new limit

1. Add it to `Limits` and give it a value in every plan in `src/config/plans.ts`
   (`Infinity` for no limit; `formatLimit()` shows it as "unlimited"). TypeScript flags any plan
   you missed.
2. Check it in every action where usage grows, inside the transaction that locks the
   organization row (`lockOrganization(tx, organization.id)`, `src/lib/db/locks.ts`), so two
   requests can't both pass:
   `if (!can(plan, "reports", used)) return { error: ... }`. Copy the pattern in
   `src/features/projects/actions.ts`.
3. At the limit, the page's primary button gives way to one message and a link to the plans,
   while the action still checks the limit itself. Messages go in every language.
4. To show it on the pricing cards, add a line to `highlights` in
   `src/features/billing/components/pricing-plans.tsx`.
5. Extend `src/lib/billing/__tests__/entitlements.test.ts` for the new limit, at and over it.

A new feature copied from Projects (the `new-feature` skill) gets steps 1 to 3 from the copy, with
the Projects values: set each plan's value, then do steps 4 and 5 here if they apply.

## A new paid plan

Follow the six steps in `docs/billing.md`, "A new paid plan":

1. The plan in `PAID_PLAN_IDS` and `PLANS` in `src/config/plans.ts`, with its `price`,
   `pricing`, `trialDays`, `support` and limits.
2. Its two price variables (`STRIPE_PRICE_<PLAN>_MONTHLY`, `_YEARLY`) in the schema and
   `STRIPE_KEYS` in `src/lib/env/schema.ts`.
3. Stripe's `prices` map in `src/lib/billing/provider.ts`.
4. The variables in `.env.example`.
5. Its name and description under `plans.<id>` in every language's `core.json`. Ask for the
   description if the requirement doesn't give one.
6. `pnpm billing:setup --write` creates its prices (locally the built-in provider needs none).
   Leave plan switching off in Stripe's Customer Portal: people change plans in the app.

TypeScript flags most places that still need the plan, but not all. Also update:

- the `PriceIds` fixture in `src/lib/billing/stripe/__tests__/stripe.test.ts` (a type error) and the
  expected products and prices in `src/lib/billing/stripe/__tests__/setup.test.ts` (fails only when
  run);
- the price variables listed in `docs/billing.md` ("By hand") and `docs/deployment.md`;
- `subscribe()` in `e2e/support/billing.ts`, whose plan names are a fixed list, and an e2e case
  in `e2e/billing.spec.ts` that buys the new plan;
- `src/features/billing/components/pricing-plans.tsx` if there are now more than four plans: its
  grid has four columns at most.

## Changing prices

Change the plan's `price` (cents per interval) in `config/plans.ts`, then run `pnpm billing:setup`: it says which prices differ, and
`--replace <key>` creates a new one (providers don't edit a price in place). Existing subscribers
keep their price until moved in the provider's dashboard.

The pages work out "2 months free" from the prices (`yearlyFreeMonths()` in
`src/lib/billing/plans.ts`) and say nothing unless every plan saves the same whole number of
months. Never type a saving into the messages.

## Done when

- `pnpm check` passes, including the entitlement tests for a new limit. It needs a `.env`
  (`pnpm dev:setup` writes one): without `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and
  `BETTER_AUTH_SECRET` its typecheck stops on invalid environment variables.
- `pnpm test:e2e e2e/billing.spec.ts e2e/marketing.spec.ts` passes: the money path (subscribe,
  webhook, entitlement, cancel) uses the local provider and must stay green, and for a new plan it
  now buys that plan; the second checks the public prices.
- The pricing page and Settings > Billing were looked at, signed out and signed in, in each
  language: both read `config/plans.ts`, so neither needs editing.
- Report what you ran and its output.

## Mistakes to avoid

- Checking `plan.id === "pro"` anywhere: it breaks the day plans change. Use `can()`.
- Granting a plan from the checkout's success page: only the webhook changes subscription state.
- Plan data copied into marketing pages: prices on public pages come from `PricingPlans`.
