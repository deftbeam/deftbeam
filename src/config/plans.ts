// Your plans, defined once: prices, limits, trials, which plans are sold at checkout or by your
// sales team, and the currency. Then run `pnpm billing:setup` to create the matching prices at
// your provider; new limits and plans: docs/billing.md, "Adding a limit or a plan".
//
// Code imports these through @/lib/billing/plans, which adds the helpers, and asks what an
// organization may do with `can()` (src/lib/billing/entitlements.ts); it never compares plan
// names. Safe to import from client components.
//
// Prices here are for DISPLAY only. What a customer actually pays is set on the provider's prices
// whose IDs you put in the provider's price variables (STRIPE_PRICE_*, ...); keep the two in sync
// when you change pricing. A per-member plan's provider price is the price of one member.
//
// Each plan's name and description are in the messages files (plans.<id>), in every language.

/**
 * The currency of every price here (ISO 4217): what pages show, what `pnpm billing:setup` creates
 * at the provider and what usage charges are billed in. Change it before your first sale; prices
 * already created at the provider keep theirs, so setup makes new ones.
 */
export const CURRENCY = "USD";

export const INTERVALS = ["monthly", "yearly"] as const;
export type Interval = (typeof INTERVALS)[number];

export type Limits = {
  /** People in the organization, counting pending invitations. */
  members: number;
  /** Example feature limit, used by the "Projects" feature. */
  projects: number;
  /** Files the organization stores, in megabytes; 0 for plans without file storage. */
  storageMb: number;
};

export type Plan = {
  id: PlanId;
  limits: Limits;
  /**
   * Price per interval in the smallest unit of `CURRENCY` (cents for USD and EUR, yen for JPY: 1900
   * is $19 or ¥1,900); per member for `perMember` plans; null for the free plan.
   */
  price: Record<Interval, number> | null;
  /**
   * `flat`: one price for the whole organization. `perMember`: the subscription's quantity
   * follows the number of members (not pending invitations), and the provider prorates changes.
   */
  pricing: "flat" | "perMember";
  /** Free days before the first payment, for organizations that never subscribed; 0 for none. */
  trialDays: number;
  /** Shown on the pricing cards (messages: plans.support.<level>). */
  support: "community" | "email" | "priority";
  /**
   * Order from the least to the most a plan gives. Moving to a higher rank is an upgrade, to a
   * lower one a downgrade, whatever the prices (lib/billing/internal/plan-change-policy.ts): a
   * per-member plan for one member can cost less than a flat plan below it. Unique per plan.
   */
  rank: number;
};

/** Plans sold at checkout. */
export const PAID_PLAN_IDS = ["pro", "business"] as const;
export type PaidPlanId = (typeof PAID_PLAN_IDS)[number];

/**
 * Plans sold by your sales team instead of at checkout: their card says "Contact sales", and a
 * subscription you create on one of their prices (STRIPE_SALES_PRICES) puts the organization on
 * them through the webhook like any other. Their `price` is null. None by default; see
 * docs/billing.md, "Plans sold by your sales team".
 */
export const SALES_PLAN_IDS = [] as const satisfies readonly string[];
export type SalesPlanId = (typeof SALES_PLAN_IDS)[number];

/** Every plan a subscription can be on. */
export const SUBSCRIPTION_PLAN_IDS = [...PAID_PLAN_IDS, ...SALES_PLAN_IDS] as const;
export type SubscriptionPlanId = (typeof SUBSCRIPTION_PLAN_IDS)[number];
export type PlanId = "free" | SubscriptionPlanId;

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    limits: {
      members: 3,
      projects: 3,
      storageMb: 0,
    },
    price: null,
    pricing: "flat",
    trialDays: 0,
    support: "community",
    rank: 0,
  },
  pro: {
    id: "pro",
    limits: {
      members: 10,
      projects: 50,
      storageMb: 0,
    },
    price: { monthly: 1900, yearly: 19000 },
    pricing: "flat",
    trialDays: 0,
    support: "email",
    rank: 1,
  },
  business: {
    id: "business",
    limits: {
      members: 50,
      projects: Number.POSITIVE_INFINITY,
      storageMb: 0,
    },
    price: { monthly: 4900, yearly: 49000 },
    pricing: "flat",
    trialDays: 0,
    support: "priority",
    rank: 2,
  },
};
