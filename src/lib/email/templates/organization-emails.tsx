import { site } from "@/config/site";

import { ActionEmail } from "./action-email";
import { emailBasics, type Translated } from "./auth-emails";

export function InvitationEmail({
  inviterName,
  organizationName,
  role,
  ownRole,
  url,
  ...i18n
}: {
  inviterName: string;
  organizationName: string;
  role: string;
  /** The label of the organization's own role, when the invitation gives one (ownRoleLabel()). */
  ownRole?: string | null;
  url: string;
} & Translated) {
  const { t } = i18n;
  const names = { inviter: inviterName, organization: organizationName, product: site.name };
  return (
    <ActionEmail
      {...emailBasics(i18n)}
      preview={t("emails.invitation.preview", names)}
      heading={t("emails.invitation.heading", names)}
      body={
        ownRole
          ? t("emails.invitation.bodyOwnRole", { ...names, role: ownRole })
          : t("emails.invitation.body", { ...names, role })
      }
      actionLabel={t("emails.invitation.action")}
      actionUrl={url}
      footnote={t("emails.invitation.footnote")}
    />
  );
}
