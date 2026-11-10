import type { PlanGrant } from "./entitlements";

// What a billing module can add to the shared billing flow without editing it. Modules are listed
// in ./extensions.ts.
export type BillingExtension = {
  /**
   * A plan the organization has outside its subscription, such as one given by hand, or null.
   * The higher of it and the subscription's plan applies while it lasts (`planInEffect`).
   */
  grantedPlan?: (organizationId: string) => Promise<PlanGrant | null>;
  /** The webhook stored a subscription change (a new subscription, a plan switch, ...). */
  subscriptionChanged?: (organizationId: string) => void;
  /** The local test portal moved a trial's end close; runs what reacts to that now. */
  trialEndingSoon?: () => Promise<void>;
};
