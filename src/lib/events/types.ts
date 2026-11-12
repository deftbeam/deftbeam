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
  "billing.checkoutStarted",
  "billing.subscriptionChanged",
  "project.created",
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
};

export type EventListener = (event: AppEvent) => Promise<void>;
