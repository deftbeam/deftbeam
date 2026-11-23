// Every kind of notification. To add one, list it here and give it a label, title and body under
// "notifications.types.<id>" in the messages files (the title and body get the values passed to
// notify() as `data`), then call notify() where it happens. See docs/notifications.md.

export type Channels = { inApp: boolean; email: boolean };

export type NotificationTypeDefinition = {
  /** Security and billing problems: always sent on the default channels, and can't be turned off. */
  essential: boolean;
  /** The channels used until the person changes them in their account settings. */
  defaults: Channels;
  /** The app page the notification and its email link to. */
  href: string;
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

export const NOTIFICATION_TYPE_IDS = Object.keys(NOTIFICATION_TYPES) as NotificationType[];

export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === "string" && Object.hasOwn(NOTIFICATION_TYPES, value);
}

/** The channels a type is sent on, given what the person saved for it (if anything). */
export function channelsFor(type: NotificationType, saved?: Channels | null): Channels {
  const definition: NotificationTypeDefinition = NOTIFICATION_TYPES[type];
  if (definition.essential || !saved) return definition.defaults;
  return { inApp: saved.inApp, email: saved.email };
}
