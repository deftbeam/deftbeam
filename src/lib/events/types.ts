// What happened in an organization, for features that keep a record of it or pass it on (an
// activity log, outgoing webhooks). recordEvent() in ./server.ts hands each event to the
// listeners in ./listeners.ts; with none listed, recording costs nothing.

export const EVENT_TYPES = [
  "member.invited",
  "member.invitationCanceled",
  "member.joined",
  "member.roleChanged",
  "member.removed",
  "member.left",
  "organization.updated",
  "organization.exported",
  "organization.deletionScheduled",
  "organization.deletionCanceled",
  "billing.checkoutStarted",
  "billing.subscriptionChanged",
  "project.created",
  "project.updated",
  "project.deleted",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export type AppEvent = {
  type: EventType;
  organizationId: string;
  /** Who did it; null when no person did (a payment provider's webhook). */
  actorId: string | null;
  /** What it was done to, when that's a record of its own. */
  target?: { type: "user" | "invitation" | "project" | "subscription"; id: string };
  /** Details, such as a role, a plan or a name, as text. */
  data?: Record<string, string>;
  /** The address the request came from, when a person made it. */
  ip: string | null;
  at: Date;
  /**
   * Someone who did it on the actor's behalf (`by` says in what capacity, such as "support"), so
   * the organization can see it wasn't the actor themselves. Filled from the request by
   * `onBehalfSources` (./listeners.ts) unless the caller gives it.
   */
  onBehalf?: OnBehalf;
};

export type OnBehalf = { by: string; id: string; name: string };

export type EventListener = (event: AppEvent) => Promise<void>;

/** Says who, if anyone, is acting on the actor's behalf in the current request; null if nobody. */
export type OnBehalfSource = () => Promise<OnBehalf | null>;
