import { site } from "@/config/site";
import type { NotificationType } from "@/lib/notifications/types";

import { ActionEmail } from "./action-email";
import { emailBasics, type Translated } from "./auth-emails";

/**
 * The email for a notification type without one of its own: its title and body, a link to the
 * page it's about and, for types that can be turned off, an unsubscribe link.
 */
export function NotificationEmail({
  type,
  data,
  organizationName,
  url,
  unsubscribeUrl,
  ...i18n
}: {
  type: NotificationType;
  data: Record<string, string>;
  organizationName: string;
  url: string;
  unsubscribeUrl?: string;
} & Translated) {
  const { t } = i18n;
  const title = t(`notifications.types.${type}.title`, data);
  return (
    <ActionEmail
      {...emailBasics(i18n)}
      preview={title}
      heading={title}
      body={t(`notifications.types.${type}.body`, data)}
      actionLabel={t("notifications.email.action", { product: site.name })}
      actionUrl={url}
      footnote={t("notifications.email.footnote", { organization: organizationName })}
      footerLink={
        unsubscribeUrl
          ? { label: t("notifications.email.unsubscribe"), url: unsubscribeUrl }
          : undefined
      }
    />
  );
}
