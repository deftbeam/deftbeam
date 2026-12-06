import type { CspSource } from "../../security/csp";

// Stripe's part of the Content Security Policy. Checkout and the customer portal are Stripe's own
// pages, reached by navigating there; a form that posts without JavaScript is redirected there,
// which `form-action` must allow.
export const stripeCsp: CspSource = (env) =>
  env.BILLING_PROVIDER === "stripe"
    ? { "form-action": ["https://checkout.stripe.com", "https://billing.stripe.com"] }
    : {};
