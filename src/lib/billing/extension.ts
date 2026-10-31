// What a billing module can add to the shared billing flow without editing it. Modules are listed
// in ./extensions.ts.
export type BillingExtension = {
  /** The webhook stored a subscription change (a new subscription, a plan switch, ...). */
  subscriptionChanged?: (organizationId: string) => void;
  /** The local test portal moved a trial's end close; runs what reacts to that now. */
  trialEndingSoon?: () => Promise<void>;
};
