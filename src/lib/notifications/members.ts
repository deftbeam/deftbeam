import { and, eq } from "drizzle-orm";

import { localeOf } from "@/i18n/locale";
import { localizedPath } from "@/i18n/paths";
import type { Locale } from "@/i18n/routing";
import { getTranslator, type Translator } from "@/i18n/translator";
import { organizationHref } from "@/lib/auth/callback-url";
import { loadOrganizationRoles } from "@/lib/auth/organization-roles";
import { hasPermission, type PermissionRequest } from "@/lib/auth/permissions";
import { hasRole, type Role } from "@/lib/auth/roles";
import { member, notification, notificationPreference, organization, user } from "@/lib/db/schema";
import type { EmailMessage } from "@/lib/email/deliver";
import { NotificationEmail } from "@/lib/email/templates/notification-emails";
import type { Env } from "@/lib/env/schema";
import type { JobDatabase } from "@/lib/jobs/define";
import { createLogger } from "@/lib/logger";

import { channelsFor, NOTIFICATION_TYPES, notificationHref, type NotificationType } from "./types";
import { createUnsubscribeToken } from "./unsubscribe";

const log = createLogger("notifications");

// The work behind notify() (./server.ts), with the database, settings and email sending passed
// in, so background jobs can notify too (they can't import server-only modules): a job passes its
// own `db` and `env` and queues the emails (docs/notifications.md, "From a background job").

export type NotifyOptions = {
  type: NotificationType;
  organizationId: string;
  /**
   * Who to tell: members with these permissions (`{ billing: ["view"] }`, see
   * src/lib/auth/permissions.ts), and members with these user IDs.
   */
  to: {
    permission?: PermissionRequest;
    userIds?: string[];
    /** @deprecated Use `permission`. Kept so projects built on an earlier version still compile. */
    minimumRole?: Role;
  };
  /** Leaves out one person, usually whoever caused it. */
  except?: string;
  /**
   * Values for the type's messages and its link (a record's ID). `organization` (its name) is
   * always included. Stored, and sent to the recipient's browser.
   */
  data?: Record<string, string>;
  /**
   * An email of the type's own instead of the standard notification email. Gets the recipient's
   * translator and language, the link to the notification's page, and `data` with `organization`.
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

export type NotifyContext = {
  db: JobDatabase;
  env: Pick<Env, "NEXT_PUBLIC_APP_URL" | "BETTER_AUTH_SECRET">;
  sendEmail: (message: EmailMessage) => Promise<void>;
};

/** See notify() in ./server.ts. */
export async function notifyMembers(
  { db, env, sendEmail }: NotifyContext,
  { type, organizationId, to, except, data = {}, email }: NotifyOptions,
) {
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
  // Members can hold roles the organization defined for itself.
  await loadOrganizationRoles(db, organizationId);

  const people = members
    .filter(
      (recipient) =>
        recipient.id !== except &&
        ((to.permission && hasPermission(recipient.role, to.permission)) ||
          (to.minimumRole && hasRole(recipient.role, to.minimumRole)) ||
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

  const appUrl = (href: string, locale: Locale) =>
    `${env.NEXT_PUBLIC_APP_URL}${localizedPath(href, locale)}`;

  await Promise.all(
    people
      .filter((person) => person.channels.email)
      .map(async (person) => {
        try {
          const locale = localeOf(person);
          const t = await getTranslator(locale);
          // The bell lists only the active organization's; an email is read anywhere.
          const url = appUrl(
            organizationHref(organizationId, notificationHref(type, values)),
            locale,
          );
          if (email) {
            await sendEmail({ to: person.email, ...email({ t, locale, url, data: values }) });
            return;
          }
          // Emails people can turn off carry one-click unsubscribe (RFC 8058): a POST to the API
          // route, which mail providers send for their own "Unsubscribe" button, and a page for
          // the link in the email itself, so a link scanner opening it can't unsubscribe anyone.
          const essential: boolean = NOTIFICATION_TYPES[type].essential;
          const token = essential
            ? null
            : createUnsubscribeToken(env.BETTER_AUTH_SECRET, person.id, type);
          await sendEmail({
            to: person.email,
            subject: t(`notifications.types.${type}.title`, values),
            react: NotificationEmail({
              type,
              data: values,
              organizationName: person.organizationName,
              url,
              unsubscribeUrl: token
                ? `${appUrl("/unsubscribe", locale)}?token=${token}`
                : undefined,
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
        } catch (error) {
          log.error("email failed", { type, to: person.email, error });
        }
      }),
  );
}
