import "server-only";

import { and, eq } from "drizzle-orm";

import { localeOf } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getTranslator, type Translator } from "@/i18n/translator";
import { hasRole, type Role } from "@/lib/auth/roles";
import { db } from "@/lib/db";
import { member, notification, notificationPreference, organization, user } from "@/lib/db/schema";
import { sendEmail } from "@/lib/email/send";
import { NotificationEmail } from "@/lib/email/templates/notification-emails";
import { env } from "@/lib/env";

import { channelsFor, NOTIFICATION_TYPES, type NotificationType } from "./types";
import { createUnsubscribeToken } from "./unsubscribe";

export type NotifyOptions = {
  type: NotificationType;
  organizationId: string;
  /** Who to tell: members with at least this role, and members with these user IDs. */
  to: { minimumRole?: Role; userIds?: string[] };
  /** Leaves out one person, usually whoever caused it. */
  except?: string;
  /** Values for the type's messages. `organization` (its name) is always included. */
  data?: Record<string, string>;
  /**
   * An email of the type's own instead of the standard notification email. Gets the recipient's
   * translator and language, the link to the type's page, and `data` with `organization`.
   */
  email?: (recipient: {
    t: Translator;
    locale: Locale;
    url: string;
    data: Record<string, string>;
  }) => {
    subject: string;
    react: React.ReactElement;
  };
};

function appUrl(href: string, locale: Locale) {
  return `${env.NEXT_PUBLIC_APP_URL}${getPathname({ href, locale })}`;
}

/**
 * Tells members of an organization about something: an in-app notification and an email, each
 * when the person wants it (src/lib/notifications/types.ts has the defaults). Only current
 * members are told. Delivery problems are logged, not thrown, so the action that caused the
 * notification never fails because of it; call it inside `after()` where a request waits.
 */
export async function notify({
  type,
  organizationId,
  to,
  except,
  data = {},
  email,
}: NotifyOptions) {
  const members = await db
    .select({
      id: user.id,
      role: member.role,
      email: user.email,
      locale: user.locale,
      organizationName: organization.name,
      inApp: notificationPreference.inApp,
      wantsEmail: notificationPreference.email,
    })
    .from(member)
    .innerJoin(user, eq(member.userId, user.id))
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .leftJoin(
      notificationPreference,
      and(eq(notificationPreference.userId, user.id), eq(notificationPreference.type, type)),
    )
    .where(eq(member.organizationId, organizationId));

  const people = members
    .filter(
      (recipient) =>
        recipient.id !== except &&
        ((to.minimumRole && hasRole(recipient.role, to.minimumRole)) ||
          to.userIds?.includes(recipient.id)),
    )
    .map((recipient) => {
      const saved =
        recipient.inApp === null || recipient.wantsEmail === null
          ? null
          : { inApp: recipient.inApp, email: recipient.wantsEmail };
      return { ...recipient, channels: channelsFor(type, saved) };
    });

  const values = { ...data, organization: people[0]?.organizationName ?? "" };
  const inApp = people.filter((person) => person.channels.inApp);
  if (inApp.length > 0) {
    await db
      .insert(notification)
      .values(inApp.map((person) => ({ userId: person.id, organizationId, type, data: values })));
  }

  await Promise.all(
    people
      .filter((person) => person.channels.email)
      .map((person) =>
        emailOne(person, { type, values, email }).catch((error) =>
          console.error(`[notifications] ${type} email to ${person.email} failed`, error),
        ),
      ),
  );
}

async function emailOne(
  person: { id: string; email: string; locale: string | null; organizationName: string },
  {
    type,
    values,
    email,
  }: { type: NotificationType; values: Record<string, string> } & Pick<NotifyOptions, "email">,
) {
  const locale = localeOf(person);
  const t = await getTranslator(locale);
  const url = appUrl(NOTIFICATION_TYPES[type].href, locale);

  if (email) {
    await sendEmail({ to: person.email, ...email({ t, locale, url, data: values }) });
    return;
  }

  // Emails people can turn off carry one-click unsubscribe (RFC 8058): a POST to the API route,
  // which mail providers send for their own "Unsubscribe" button, and a page for the link in the
  // email itself, so a link scanner opening it can't unsubscribe anyone.
  const essential: boolean = NOTIFICATION_TYPES[type].essential;
  const token = essential ? null : createUnsubscribeToken(env.BETTER_AUTH_SECRET, person.id, type);
  const unsubscribeUrl = token ? `${appUrl("/unsubscribe", locale)}?token=${token}` : undefined;
  await sendEmail({
    to: person.email,
    subject: t(`notifications.types.${type}.title`, values),
    react: NotificationEmail({
      type,
      data: values,
      organizationName: person.organizationName,
      url,
      unsubscribeUrl,
      t,
      locale,
    }),
    headers: token
      ? {
          "List-Unsubscribe": `<${env.NEXT_PUBLIC_APP_URL}/api/notifications/unsubscribe?token=${token}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
      : undefined,
  });
}

/** Turns one type of email off for a person, keeping their in-app choice. */
export async function turnOffEmail(userId: string, type: NotificationType) {
  if (NOTIFICATION_TYPES[type].essential) return;
  const [saved] = await db
    .select({ inApp: notificationPreference.inApp, email: notificationPreference.email })
    .from(notificationPreference)
    .where(and(eq(notificationPreference.userId, userId), eq(notificationPreference.type, type)));
  const { inApp } = channelsFor(type, saved);
  await db
    .insert(notificationPreference)
    .values({ userId, type, inApp, email: false })
    .onConflictDoUpdate({
      target: [notificationPreference.userId, notificationPreference.type],
      set: { email: false },
    });
}
