// Every kind of notification. To add one, list it here and give it a label, title and body under
// "notifications.types.<id>" in the messages files (the title and body get the values passed to
// notify() as `data`), then call notify() where it happens. See docs/notifications.md.

import { safeCallbackUrl } from "@/lib/auth/callback-url";

export type Channels = { inApp: boolean; email: boolean };

export type NotificationTypeDefinition = {
  /** Security and billing problems: always sent on the default channels, and can't be turned off. */
  essential: boolean;
  /** The channels used until the person changes them in their account settings. */
  defaults: Channels;
  /**
   * The app page the notification and its email link to: a path, or a function of the
   * notification's `data` for a record's own page. A stored notification may lack a value added
   * to the type later, so the function needs a page to fall back to.
   */
  href: string | ((data: Partial<Record<string, string>>) => string);
};

export const NOTIFICATION_TYPES = {
  invitationAccepted: {
    essential: false,
    defaults: { inApp: true, email: true },
    href: "/settings/members",
  },
  memberRemoved: {
    essential: false,
    defaults: { inApp: true, email: false },
    href: "/settings/members",
  },
  paymentFailed: {
    essential: true,
    defaults: { inApp: true, email: true },
    href: "/settings/billing",
  },
  // A full export is how data leaves with someone who's about to go, so the other owners always
  // hear of it.
  organizationExported: {
    essential: true,
    defaults: { inApp: true, email: true },
    href: "/settings/organization",
  },
  // Every owner hears of it at once: it's their last chance to stop it.
  organizationDeletionScheduled: {
    essential: true,
    defaults: { inApp: true, email: true },
    href: "/settings/organization",
  },
} satisfies Record<string, NotificationTypeDefinition>;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

/** How long notifications are kept, read or not: the daily cleanup job removes older ones. */
export const NOTIFICATION_DAYS = 90;

export const NOTIFICATION_TYPE_IDS = Object.keys(NOTIFICATION_TYPES) as NotificationType[];

export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === "string" && Object.hasOwn(NOTIFICATION_TYPES, value);
}

/**
 * The page a notification opens, in the app and from its email. A link built from `data` can hold
 * what someone typed (a name, a slug), so one that would leave the site opens the dashboard.
 */
export function notificationHref(type: NotificationType, data: Record<string, string>): string {
  const definition: NotificationTypeDefinition = NOTIFICATION_TYPES[type];
  return safeCallbackUrl(
    typeof definition.href === "function" ? definition.href(data) : definition.href,
  );
}

/** The channels a type is sent on, given what the person saved for it (if anything). */
export function channelsFor(type: NotificationType, saved?: Channels | null): Channels {
  const definition: NotificationTypeDefinition = NOTIFICATION_TYPES[type];
  if (definition.essential || !saved) return definition.defaults;
  return { inApp: saved.inApp, email: saved.email };
}
